import type { CallCasePack, CaseTransition, CaseVariant } from '../domain/casepack/schema.js';
import type { PedagogicalResource } from '../domain/corpus/schema.js';
import type {
  AuthorizedAction, ContactField, Criterion, SessionState, StudentIntent,
} from '../domain/harness/contracts.js';

export type Progress = {
  disclosed: ReadonlySet<ContactField>;
  purpose: boolean;
  limit: boolean;
  alternativeOffered: boolean;
  nextStepOffered: boolean;
  interviewOffered: boolean;
  objectionPresented: boolean;
  questionsPresented: number;
  clarifications: number;
};
export type CallState = Extract<SessionState, 'RECEPTIONIST' | 'MANAGER' | 'INTERVIEW'>;
export type Effect = {
  text: string;
  edge?: CaseTransition;
  field?: ContactField;
  objectionId?: string;
  questionId?: string;
  flag?: 'limit' | 'alternativeOffered' | 'nextStepOffered' | 'interviewOffered';
  close?: 'learner-ended' | 'clarification-limit';
  opportunity?: Criterion;
};
type Facts = {
  pack: CallCasePack;
  variant: CaseVariant;
  state: CallState;
  progress: Progress;
  corpus: ReadonlyMap<string, PedagogicalResource>;
};

export function clarification({ pack, state, progress }: Facts): Effect {
  if (progress.clarifications + 1 >= pack.difficulty.maxClarifications) {
    return { text: 'I think we should finish the call here. Goodbye.', close: 'clarification-limit' };
  }
  if (pack.family === 'definitive-refusal' && state === 'MANAGER' && progress.objectionPresented) {
    return { text: 'I am afraid the decision is final.' };
  }
  return { text: 'Could you clarify what you mean?' };
}

const stages = { RECEPTIONIST: 'reception', MANAGER: 'manager', INTERVIEW: 'interview' } as const;

function contactFields(pack: CallCasePack): Record<ContactField, string> {
  const { email, phone } = pack.hidden.contact;
  return { name: pack.hidden.manager.name, email, phone };
}

function normalized(input: string, field?: ContactField): string {
  if (field === 'phone') return input.replace(/[\s()-]/g, '').replace(/^\+44/, '0');
  return input.trim().replace(/\s+/g, ' ').toLowerCase();
}

function verifiedContact(intent: StudentIntent, pack: CallCasePack, progress: Progress): boolean {
  if (intent.kind !== 'read-back') return false;
  const values = contactFields(pack);
  return (Object.keys(values) as ContactField[]).every(field => {
    const actual = intent.fields[field];
    if (pack.hidden.contact.disclosure[field] === 'withheld') return actual === undefined;
    return progress.disclosed.has(field) && actual !== undefined &&
      normalized(actual, field) === normalized(values[field], field);
  });
}

function interviewQuestion(facts: Facts): Effect | undefined {
  const id = facts.variant.interviewQuestions[facts.progress.questionsPresented];
  if (!id) return;
  const entry = facts.corpus.get(id);
  if (entry?.kind === 'interview-question') return { text: entry.prompt, questionId: id };
}

function transition(facts: Facts, intent: StudentIntent, name: CaseTransition['event']): Effect | undefined {
  const { pack, state, variant, progress } = facts;
  const edge = pack.transitions.find(item => item.event === name && item.from === stages[state] &&
    (item.when === 'always' || variant.interviewQuestions.length > 0));
  if (!edge || !progress.purpose) return;

  switch (name) {
    case 'verify-contact':
    case 'verify-partial':
      if (verifiedContact(intent, pack, progress)) {
        return { edge, text: 'Yes, those details are correct. Thank you for calling.' };
      }
      break;
    case 'use-alternative': {
      const address = pack.hidden.contact.alternative?.address;
      if (intent.kind === 'confirm-alternative' && progress.alternativeOffered && address &&
          normalized(intent.address) === normalized(address)) {
        return { edge, text: 'Yes, that is the correct route. Thank you for calling.' };
      }
      break;
    }
    case 'acknowledge-no-disclosure':
    case 'acknowledge-unavailable':
      if (intent.kind === 'acknowledge-limit' && progress.limit) {
        return { edge, text: 'Thank you for understanding. Goodbye.' };
      }
      break;
    case 'agree-callback':
    case 'agree-next-step':
      if (intent.kind === 'confirm-next-step' && progress.nextStepOffered) {
        return { edge, text: 'That is fine. Thank you for calling.' };
      }
      break;
    case 'transfer':
      if (intent.kind === 'request-manager' && pack.scenario === 'S2' && pack.hidden.managerAccess === 'available') {
        return { edge, text: 'Certainly. I can put you through to the manager.' };
      }
      break;
    case 'invite-interview': {
      const question = interviewQuestion(facts);
      if (intent.kind === 'accept-interview' && progress.interviewOffered && question) {
        return { ...question, edge };
      }
      break;
    }
    case 'complete-interview':
      if (intent.kind === 'interview-response' && progress.questionsPresented > 0 &&
          progress.questionsPresented === variant.interviewQuestions.length) {
        return { edge, text: 'Thank you for your time and for answering my questions.' };
      }
      break;
    case 'accept-refusal':
      if (intent.kind === 'acknowledge-refusal' && progress.objectionPresented) {
        return { edge, text: 'Thank you for understanding. Goodbye.' };
      }
      break;
  }
}

export function authorize(facts: Facts, intent: StudentIntent, action: AuthorizedAction): Effect | undefined {
  const { pack, variant, progress, state, corpus } = facts;
  const contact = pack.hidden.contact;
  if (action.kind === 'clarify') return clarification(facts);
  if (action.kind === 'acknowledge' && intent.kind === 'close') {
    return { text: 'Thank you for calling. Goodbye.', close: 'learner-ended' };
  }
  const finalRefusal = pack.family === 'definitive-refusal' && state === 'MANAGER' && progress.objectionPresented;
  if (finalRefusal && (action.kind !== 'transition' || action.event !== 'accept-refusal')) return;
  if (action.kind === 'acknowledge' && intent.kind === 'state-purpose' && state === 'RECEPTIONIST') {
    return { text: 'Thank you. How can I help?' };
  }
  if (!progress.purpose) return;
  const firstContact = pack.scenario === 'S1' && state === 'RECEPTIONIST';
  switch (action.kind) {
    case 'disclose-contact':
    case 'deny-contact':
      if (!firstContact || (intent.kind !== 'request-contact' && intent.kind !== 'repeat-contact') ||
          intent.field !== action.field) return;
      if (intent.kind === 'repeat-contact' && !progress.disclosed.has(action.field)) return;
      if (action.kind === 'deny-contact') {
        if (contact.disclosure[action.field] === 'withheld') {
          return { text: 'I am afraid I cannot share that detail.', flag: 'limit', opportunity: 'acknowledge-limit' };
        }
        return;
      }
      if (contact.disclosure[action.field] === 'on-request') {
        const label = { name: 'contact name', phone: 'telephone number', email: 'email address' }[action.field];
        return { text: `The recruitment ${label} is ${contactFields(pack)[action.field]}.`, field: action.field };
      }
      return;
    case 'offer-alternative':
      if (firstContact && intent.kind === 'request-alternative' && contact.alternative) {
        return { text: `You can use ${contact.alternative.address}.`, flag: 'alternativeOffered',
          opportunity: 'identify-approved-channel' };
      }
      return;
    case 'present-objection': {
      const id = variant.objectionId;
      if (!id || (action.id !== undefined && action.id !== id) || progress.objectionPresented) return;
      const onWithheld = firstContact &&
        ((intent.kind === 'request-contact' && contact.disclosure[intent.field] === 'withheld') ||
         intent.kind === 'request-alternative');
      const onUnavailable = state === 'RECEPTIONIST' && pack.hidden.managerAccess === 'unavailable' &&
        intent.kind === 'request-manager';
      const onFollowup = state === 'MANAGER' && intent.kind === 'follow-up';
      const entry = corpus.get(id);
      if ((!onWithheld && !onUnavailable && !onFollowup) || entry?.kind !== 'objection') return;
      const effect: Effect = { text: entry.prompt, objectionId: id };
      if (onWithheld || onUnavailable) {
        effect.flag = 'limit';
        effect.opportunity = 'acknowledge-limit';
      } else if (pack.family === 'definitive-refusal') effect.opportunity = 'respect-refusal';
      return effect;
    }
    case 'offer-next-step':
      if (state === 'RECEPTIONIST' && pack.hidden.managerAccess === 'unavailable' &&
          intent.kind === 'request-next-step' && progress.limit) {
        return { text: 'We can arrange a time for you to call back.', flag: 'nextStepOffered', opportunity: 'agree-next-step' };
      }
      if (state === 'MANAGER' && pack.family !== 'definitive-refusal' &&
          (intent.kind === 'follow-up' || intent.kind === 'request-next-step')) {
        return { text: pack.hidden.applicationStatus === 'not-found'
          ? 'You can resend the application so I can check again.' : 'You can check back later.',
        flag: 'nextStepOffered', opportunity: 'agree-next-step' };
      }
      return;
    case 'offer-interview':
      if (state === 'MANAGER' && intent.kind === 'follow-up' &&
          variant.interviewQuestions.length > 0 && !progress.interviewOffered) {
        return { text: 'Would you be willing to answer a few questions about the placement?',
          flag: 'interviewOffered' };
      }
      return;
    case 'ask-interview-question': {
      if (state !== 'INTERVIEW' || intent.kind !== 'interview-response' || !progress.questionsPresented) return;
      const next = interviewQuestion(facts);
      return next && (action.id === undefined || next.questionId === action.id) ? next : undefined;
    }
    case 'transition':
      return transition(facts, intent, action.event);
    default:
      return;
  }
}

export function allowedActions(facts: Facts, intent: StudentIntent): AuthorizedAction[] {
  const candidates: AuthorizedAction[] = [
    ...facts.pack.transitions.map(edge => ({ kind: 'transition' as const, event: edge.event })),
    { kind: 'present-objection' }, { kind: 'offer-alternative' }, { kind: 'offer-interview' },
    { kind: 'offer-next-step' }, { kind: 'ask-interview-question' }, { kind: 'acknowledge' },
  ];
  if (intent.kind === 'request-contact' || intent.kind === 'repeat-contact') {
    candidates.push({ kind: 'disclose-contact', field: intent.field }, { kind: 'deny-contact', field: intent.field });
  }
  return candidates.filter(action => authorize(facts, intent, action) !== undefined);
}
