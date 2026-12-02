import type { CaseTransition } from '../domain/casepack/schema.js';
import {
  loadEngineeringCasePacks, loadPrivateCasePacks, selectCaseVariant, studentBriefing,
} from '../domain/casepack/validate.js';
import { loadTeacherCorpus } from '../domain/corpus/validate.js';
import { commandSchema, proposalSchema, sessionIdSchema } from '../domain/harness/contracts.js';
import type {
  ConfirmedObservation, ContactField, Criterion, DispatchResult, EvidencePayload, ObjectiveOutcome,
  Rejection, Response, SessionCommand, SessionEvent, SessionState, StudentIntent, TurnResolution,
} from '../domain/harness/contracts.js';
import { allowedActions, authorize, clarification } from './authorize.js';
import type { CallState, Effect, Progress } from './authorize.js';

type Initialization = { sessionId: string; caseId: string; seed: string; casePacks: unknown } &
  ({ source: 'engineering' } | { source: 'private'; corpus: unknown });

const lifecycle = {
  prepare: ['SETUP', 'BRIEFING'],
  begin: ['BRIEFING', 'RECEPTIONIST'],
  'open-reflection': ['CLOSING', 'REFLECTION'],
  'finish-reflection': ['REFLECTION', 'ASSESSMENT_PENDING'],
  'continue-to-remediation': ['ASSESSMENT_PENDING', 'REMEDIATION_PENDING'],
} as const;
const stateOfStage = {
  reception: 'RECEPTIONIST', manager: 'MANAGER', interview: 'INTERVIEW', closed: 'CLOSING',
} as const;

function isCall(state: SessionState): state is CallState {
  return state === 'RECEPTIONIST' || state === 'MANAGER' || state === 'INTERVIEW';
}

export class ConversationHarness {
  static start(input: Initialization) {
    const sessionId = sessionIdSchema.parse(input.sessionId);
    if (typeof input.seed !== 'string' || input.seed.length > 256) throw new Error('Invalid seed');
    const corpus = input.source === 'private' ? loadTeacherCorpus(input.corpus) : undefined;
    const set = corpus ? loadPrivateCasePacks(input.casePacks, corpus) : loadEngineeringCasePacks(input.casePacks);
    const pack = set.packs.find(item => item.id === input.caseId);
    if (!pack) throw new Error('Unknown CasePack ID');
    const variant = selectCaseVariant(pack, input.seed);
    const records = new Map(corpus?.resources.map(record => [record.id, record]));
    return new ConversationHarness(sessionId, pack, variant, records, corpus?.version ?? null);
  }

  readonly #sessionId;
  readonly #pack;
  readonly #variant;
  readonly #corpus;
  readonly #corpusVersion;
  #state: SessionState = 'SETUP';
  #commandSequence = 0;
  #turns = 0;
  #pending: { turnId: string; text: string } | null = null;
  #events: SessionEvent[] = [];
  #achievements = new Map<Criterion, string>();
  #opportunities = new Map<Criterion, string>();
  #objectivesFinalized = false;
  readonly #disclosed = new Set<ContactField>();
  #progress: Progress = {
    disclosed: this.#disclosed, purpose: false, limit: false, alternativeOffered: false,
    nextStepOffered: false, interviewOffered: false, objectionPresented: false,
    questionsPresented: 0, clarifications: 0,
  };

  private constructor(
    sessionId: string,
    pack: Parameters<typeof studentBriefing>[0],
    variant: ReturnType<typeof selectCaseVariant>,
    corpus: Parameters<typeof authorize>[0]['corpus'],
    corpusVersion: string | null,
  ) {
    this.#sessionId = sessionId;
    this.#pack = pack;
    this.#variant = variant;
    this.#corpus = corpus;
    this.#corpusVersion = corpusVersion;
  }

  snapshot() {
    return {
      sessionId: this.#sessionId, state: this.#state,
      role: this.#state === 'RECEPTIONIST' ? 'receptionist' as const :
        isCall(this.#state) ? 'manager' as const : null,
      briefing: this.#state === 'SETUP' ? null : studentBriefing(this.#pack),
      pendingTurnId: this.#pending?.turnId ?? null,
    };
  }

  providerTurn() {
    const { role } = this.snapshot();
    return this.#pending && role ? { ...this.#pending, role } : null;
  }

  allowedActions(turnId: string, intent: StudentIntent) {
    const state = this.#state;
    if (!isCall(state) || this.#pending?.turnId !== turnId) return [];
    return allowedActions({
      pack: this.#pack, variant: this.#variant, state, progress: this.#progress, corpus: this.#corpus,
    }, intent);
  }

  // Local audit only. Do not send this view to the learner or a provider.
  evidence() {
    return {
      caseId: this.#pack.id, caseVersion: this.#pack.version, variantId: this.#variant.id,
      corpusVersion: this.#corpusVersion, events: structuredClone(this.#events),
    };
  }

  #emit(payload: EvidencePayload): string {
    const sequence = this.#events.length + 1;
    const id = `${this.#sessionId}:e${sequence}`;
    this.#events.push({ ...payload, id, sequence });
    return id;
  }

  #move(to: SessionState, cause: string, turnId?: string) {
    this.#emit({ kind: 'state-transition', from: this.#state, to, cause, ...(turnId ? { turnId } : {}) });
    this.#state = to;
  }

  #finalize(callOutcome: CaseTransition['outcome'] | null) {
    if (this.#objectivesFinalized) return;
    this.#objectivesFinalized = true;
    const outcomes: ObjectiveOutcome[] = this.#pack.objectives.map(({ criterion }) => {
      const achieved = this.#achievements.get(criterion);
      if (achieved) return { criterion, status: 'achieved', evidenceId: achieved };
      const opportunity = this.#state === 'ABORTED' ? undefined : this.#opportunities.get(criterion);
      return opportunity ? { criterion, status: 'missed', evidenceId: opportunity } :
        { criterion, status: 'not-observed' };
    });
    this.#emit({ kind: 'objectives-finalized', outcomes, callOutcome });
  }

  #close(cause: string, turnId?: string, outcome: CaseTransition['outcome'] | null = null) {
    this.#pending = null;
    this.#move('CLOSING', cause, turnId);
    this.#finalize(outcome);
  }

  #opportunity(turnId: string, criterion: Criterion) {
    if (this.#pack.objectives.some(item => item.criterion === criterion) && !this.#opportunities.has(criterion)) {
      this.#opportunities.set(criterion, this.#emit({ kind: 'objective-opportunity', turnId, criterion }));
    }
  }

  #achieve(turnId: string, criterion: Criterion) {
    if (this.#pack.objectives.some(item => item.criterion === criterion) && !this.#achievements.has(criterion)) {
      this.#achievements.set(criterion, this.#emit({ kind: 'objective-achieved', turnId, criterion }));
    }
  }

  #apply(effect: Effect, response: Response, observed?: ConfirmedObservation) {
    const { turnId } = response;
    const responseId = this.#emit({ kind: 'interlocutor-response', response });
    if (effect.field) {
      this.#disclosed.add(effect.field);
      this.#emit({ kind: 'contact-disclosed', turnId, field: effect.field });
      const disclosure = this.#pack.hidden.contact.disclosure;
      const permitted = (Object.keys(disclosure) as ContactField[]).filter(field => disclosure[field] === 'on-request');
      if (permitted.every(field => this.#disclosed.has(field))) {
        this.#opportunity(turnId, permitted.length === 3 ? 'verify-contact' : 'verify-partial-contact');
      }
    }
    if (effect.flag) this.#progress[effect.flag] = true;
    if (effect.objectionId) {
      this.#progress.objectionPresented = true;
      this.#emit({ kind: 'objection-presented', turnId, objectionId: effect.objectionId, responseId });
    }
    if (effect.questionId) {
      this.#progress.questionsPresented++;
      this.#emit({ kind: 'interview-question-presented', turnId, questionId: effect.questionId, responseId });
      this.#opportunity(turnId, 'respond-to-interview');
    }
    if (effect.opportunity) this.#opportunity(turnId, effect.opportunity);
    if (effect.edge?.to === 'closed') this.#opportunity(turnId, 'close-professionally');
    if (observed) {
      this.#emit({ kind: 'observed-intent', turnId, intent: observed.intent.kind });
      if (observed.intent.kind === 'state-purpose' && this.#state === 'RECEPTIONIST') {
        this.#progress.purpose = true;
        this.#achieve(turnId, 'state-purpose');
      }
      if (observed.intent.kind === 'interview-response' && this.#state === 'INTERVIEW' &&
          (effect.questionId || effect.edge?.event === 'complete-interview')) {
        this.#achieve(turnId, 'respond-to-interview');
      }
      if (observed.politeClose && (effect.edge?.to === 'closed' || effect.close === 'learner-ended')) {
        this.#achieve(turnId, 'close-professionally');
      }
    }
    if (effect.edge) {
      const { event, to, observes, outcome } = effect.edge;
      for (const criterion of observes) {
        if (criterion !== 'state-purpose' && criterion !== 'close-professionally' &&
            criterion !== 'respond-to-interview') this.#achieve(turnId, criterion);
      }
      if (to === 'closed') this.#close(event, turnId, outcome);
      else this.#move(stateOfStage[to], event, turnId);
    } else if (effect.close) {
      this.#close(effect.close, turnId);
    }
    if (isCall(this.#state) && this.#turns >= this.#pack.closing.maxTurns) {
      this.#close('turn-limit', turnId);
    }
  }

  #resolve(command: TurnResolution, state: CallState): DispatchResult {
    const { turnId, confirmation } = command;
    const role = state === 'RECEPTIONIST' ? 'receptionist' : 'manager';
    const facts = { pack: this.#pack, variant: this.#variant, state, progress: this.#progress, corpus: this.#corpus };
    const proposal = proposalSchema.safeParse(command.proposal);
    let rejection: Rejection | undefined;
    let effect: Effect | undefined;
    if (!proposal.success) rejection = 'malformed-proposal';
    else {
      const { action, interpretation } = proposal.data;
      if (proposal.data.role !== role) rejection = 'wrong-role';
      else {
        this.#emit({ kind: 'interpretation', turnId, reading: interpretation });
        const independentlyMarkedAnswer = interpretation.status === 'unknown' &&
          state === 'INTERVIEW' && confirmation?.intent.kind === 'interview-response';
        if (confirmation && !independentlyMarkedAnswer &&
            (interpretation.status !== 'inferred' || interpretation.intent !== confirmation.intent.kind)) {
          rejection = 'contradictory-interpretation';
        } else if (action.kind === 'clarify') {
          effect = clarification(facts);
        } else if (!confirmation) {
          rejection = 'unconfirmed-intent';
        } else {
          effect = authorize(facts, confirmation.intent, action);
          if (!effect) rejection = 'unauthorized-action';
        }
      }
    }
    const action = !rejection && proposal.success ? proposal.data.action : { kind: 'clarify' as const };
    if (rejection) this.#emit({ kind: 'proposal-rejected', turnId, reason: rejection });
    const resolved = effect ?? clarification(facts);
    if (action.kind === 'clarify') this.#progress.clarifications++;
    else this.#progress.clarifications = 0;
    this.#pending = null;
    const response: Response = { turnId, role, text: resolved.text, action };
    this.#apply(resolved, response, rejection ? undefined : confirmation);
    return { accepted: true, turnId, response: structuredClone(response), ...(rejection ? { rejection } : {}) };
  }

  dispatch(input: SessionCommand): DispatchResult;
  dispatch(input: unknown): DispatchResult;
  dispatch(input: unknown): DispatchResult {
    const parsed = commandSchema.safeParse(input);
    if (!parsed.success) return { accepted: false, reason: 'invalid-command' };
    const command = parsed.data;
    if (command.sessionId !== this.#sessionId) return { accepted: false, reason: 'wrong-session' };
    if (command.sequence !== this.#commandSequence + 1) return { accepted: false, reason: 'out-of-order' };
    const state = this.#state;
    const invalid = { accepted: false, reason: 'invalid-state' } as const;

    switch (command.type) {
      case 'student-turn': {
        if (!isCall(state) || this.#pending) return invalid;
        const turnId = `${this.#sessionId}:t${++this.#turns}`;
        this.#pending = { turnId, text: command.text };
        this.#emit({ kind: 'student-utterance', turnId, text: command.text });
        if (state === 'RECEPTIONIST') this.#opportunity(turnId, 'state-purpose');
        this.#commandSequence++;
        return { accepted: true, turnId };
      }
      case 'resolve-turn':
        if (!isCall(state) || this.#pending?.turnId !== command.turnId) {
          return { accepted: false, reason: 'stale-turn' };
        }
        this.#commandSequence++;
        return this.#resolve(command, state);
      case 'finish-call':
        if (!isCall(state)) return invalid;
        this.#close('learner-ended');
        break;
      case 'abort':
        if (state === 'COMPLETED' || state === 'ABORTED') return invalid;
        this.#pending = null;
        this.#move('ABORTED', 'cancelled');
        this.#finalize(null);
        break;
      case 'complete':
        if (state !== 'ASSESSMENT_PENDING' && state !== 'REMEDIATION_PENDING') return invalid;
        this.#move('COMPLETED', 'lifecycle-completed');
        break;
      default: {
        const [from, to] = lifecycle[command.type];
        if (state !== from) return invalid;
        this.#move(to, command.type);
      }
    }
    this.#commandSequence++;
    return { accepted: true };
  }
}
