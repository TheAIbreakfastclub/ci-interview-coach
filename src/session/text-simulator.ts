import type { DispatchResult, SessionCommand } from '../domain/harness/contracts.js';
import type {
  ConfirmationChoice, ConversationProvider, InteractionInput, Recognition,
} from '../domain/harness/simulation.js';
import { recognitionSchema } from '../domain/harness/simulation.js';
import { ConversationHarness } from '../harness/conversation.js';

type HarnessInput = Parameters<typeof ConversationHarness.start>[0];
type Dataset = { source: 'engineering'; casePacks: unknown } |
  { source: 'private'; casePacks: unknown; corpus: unknown };
type CommandBody<T = SessionCommand> = T extends SessionCommand ? Omit<T, 'sessionId' | 'sequence'> : never;
type Pending = { context: InteractionInput; controller: AbortController; reading?: Recognition; resolving: boolean };

export class TextSimulator {
  #harness: ConversationHarness | null = null;
  #session = 0;
  #sequence = 0;
  #pending: Pending | null = null;

  constructor(private readonly dataset: Dataset, private readonly provider: ConversationProvider) {}

  #current(): ConversationHarness {
    if (!this.#harness) throw new Error('Start a session first');
    return this.#harness;
  }

  #send(command: CommandBody): Extract<DispatchResult, { accepted: true }> {
    const harness = this.#current();
    const result = harness.dispatch({ ...command, sessionId: harness.snapshot().sessionId, sequence: this.#sequence + 1 });
    if (!result.accepted) throw new Error(`Command rejected: ${result.reason}`);
    this.#sequence++;
    return result;
  }

  start(caseId: string, seed: string) {
    const next: HarnessInput = { ...this.dataset, caseId, seed, sessionId: `J5-${this.#session + 1}` };
    const session = ConversationHarness.start(next);
    if (this.#harness && !['COMPLETED', 'ABORTED'].includes(this.#harness.snapshot().state)) this.cancel();
    this.#harness = session;
    this.#session++;
    this.#sequence = 0;
    this.#pending = null;
    this.#send({ type: 'prepare' });
    return this.snapshot();
  }

  begin() { this.#send({ type: 'begin' }); }
  snapshot() { return this.#current().snapshot(); }

  async submit(text: string) {
    const harness = this.#current();
    if (this.#pending) throw new Error('Resolve the pending turn first');
    this.#send({ type: 'student-turn', text });
    const details = harness.providerTurn();
    if (!details) throw new Error('Missing turn context');
    const controller = new AbortController();
    const pending: Pending = {
      context: { ...details, phase: harness.snapshot().state, signal: controller.signal },
      controller, resolving: false,
    };
    this.#pending = pending;
    let reading: Recognition;
    try {
      const result = recognitionSchema.safeParse(await this.provider.recognize({ ...pending.context }));
      reading = result.success ? result.data : { status: 'unknown' };
    } catch {
      reading = { status: 'unknown' };
    }
    if (this.#pending !== pending) return null;
    pending.reading = structuredClone(reading);
    return {
      turnId: details.turnId, status: reading.status,
      ...(reading.status === 'candidate' ? { candidate: reading.intent.kind,
        ...(reading.intent.kind === 'request-contact' || reading.intent.kind === 'repeat-contact'
          ? { field: reading.intent.field } : {}) } : {}),
      mayMarkInterviewResponse: reading.status === 'unknown' && pending.context.phase === 'INTERVIEW',
    };
  }

  async resolve(turnId: string, choice: ConfirmationChoice) {
    const pending = this.#pending;
    if (!pending?.reading || pending.context.turnId !== turnId || pending.resolving) return null;
    const { reading, context } = pending;
    const confirmedIntent = choice === 'confirm' && reading.status === 'candidate' ? reading.intent :
      choice === 'confirm-interview-response' && reading.status === 'unknown' && context.phase === 'INTERVIEW'
        ? { kind: 'interview-response' as const } : undefined;
    const harness = this.#current();
    const allowedActions = confirmedIntent ? harness.allowedActions(turnId, confirmedIntent) : [];
    pending.resolving = true;
    let proposal: unknown;
    try {
      proposal = await this.provider.propose({
        ...context, reading: structuredClone(reading), allowedActions,
        ...(confirmedIntent ? { confirmedIntent: structuredClone(confirmedIntent) } : {}),
      });
    } catch {
      proposal = null;
    }
    if (this.#pending !== pending) return null;
    const result = this.#send({
      type: 'resolve-turn', turnId, proposal,
      ...(confirmedIntent ? { confirmation: { intent: confirmedIntent } } : {}),
    });
    this.#pending = null;
    return result.response ?? null;
  }

  finishCall() {
    this.#send({ type: 'finish-call' });
    this.#pending?.controller.abort();
    this.#pending = null;
  }
  cancel() {
    this.#send({ type: 'abort' });
    this.#pending?.controller.abort();
    this.#pending = null;
  }

  reflect(note: string) {
    this.#send({ type: 'open-reflection' });
    this.#send({ type: 'finish-reflection' });
    this.#send({ type: 'complete' });
    return { reflectionCompleted: note.trim().length > 0, ...this.summary() };
  }

  summary() {
    const state = this.snapshot().state;
    if (!['CLOSING', 'COMPLETED', 'ABORTED'].includes(state)) throw new Error('Finish the call first');
    const { events } = this.#current().evidence();
    const final = events.find(event => event.kind === 'objectives-finalized');
    const practiceEvent = [...events].reverse().find(event =>
      event.kind === 'objection-presented' || event.kind === 'interview-question-presented');
    const presented = practiceEvent && events.find(event => event.id === practiceEvent.responseId);
    const attempt = presented && events.find(event =>
      event.sequence > presented.sequence && event.kind === 'student-utterance');
    const exercise = presented?.kind === 'interlocutor-response' &&
      (practiceEvent?.kind === 'objection-presented' || practiceEvent?.kind === 'interview-question-presented')
      ? {
          kind: practiceEvent.kind,
          evidenceId: presented.id,
          prompt: presented.response.text,
          priorAttempt: attempt?.kind === 'student-utterance' ? { text: attempt.text, evidenceId: attempt.id } : null,
        }
      : null;
    return {
      state,
      objectiveOutcomes: final?.outcomes ?? [],
      exercise,
      studentTurns: events.filter(event => event.kind === 'student-utterance').length,
      replies: events.filter(event => event.kind === 'interlocutor-response').length,
      objectionsPresented: events.filter(event => event.kind === 'objection-presented').length,
      interviewQuestionsPresented: events.filter(event => event.kind === 'interview-question-presented').length,
      confirmed: events.flatMap(event => event.kind === 'observed-intent'
        ? [{ turnId: event.turnId, kind: event.intent }] : []),
      inferred: events.filter(event => event.kind === 'interpretation' && event.reading.status === 'inferred').length,
      uncertain: events.filter(event => event.kind === 'interpretation' && event.reading.status !== 'inferred').length,
      achieved: final?.outcomes.flatMap(outcome => outcome.status === 'achieved' && outcome.evidenceId
        ? [{ criterion: outcome.criterion, evidenceId: outcome.evidenceId }] : []) ?? [],
      notObserved: final?.outcomes.filter(outcome => outcome.status === 'not-observed').length ?? 0,
      missedAfterOpportunity: final?.outcomes.filter(outcome => outcome.status === 'missed').length ?? 0,
      outcome: final?.callOutcome ?? null,
    };
  }
}
