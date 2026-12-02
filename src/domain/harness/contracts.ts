import { z } from 'zod';
import type { CallCasePack, CaseTransition } from '../casepack/schema.js';

export const sessionIdSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);
const field = z.enum(['name', 'email', 'phone']);
const role = z.enum(['receptionist', 'manager']);
const identifier = z.string().regex(/^[OQ][0-9]{2}$/);
const eventName = z.enum([
  'verify-contact', 'use-alternative', 'verify-partial', 'acknowledge-no-disclosure',
  'agree-callback', 'acknowledge-unavailable', 'transfer', 'agree-next-step', 'invite-interview',
  'complete-interview', 'accept-refusal',
]);
const simpleIntent = z.enum([
  'state-purpose', 'request-manager', 'follow-up', 'request-alternative', 'acknowledge-limit',
  'request-next-step', 'confirm-next-step', 'accept-interview', 'interview-response', 'acknowledge-refusal',
  'close', 'clarify', 'persist',
]);
export const intentKindSchema = z.enum([...simpleIntent.options, 'request-contact', 'repeat-contact', 'read-back', 'confirm-alternative']);
const value = z.string().trim().min(1).max(200);
export const intentSchema = z.union([
  z.strictObject({ kind: simpleIntent }),
  z.strictObject({ kind: z.enum(['request-contact', 'repeat-contact']), field }),
  z.strictObject({
    kind: z.literal('read-back'),
    fields: z.strictObject({ name: value.optional(), email: value.optional(), phone: value.optional() })
      .refine(fields => Object.values(fields).some(Boolean)),
  }),
  z.strictObject({ kind: z.literal('confirm-alternative'), address: value }),
]);
const interpretationSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('unknown') }),
  z.strictObject({ status: z.literal('ambiguous'), candidates: z.array(intentKindSchema).min(1).max(5)
    .refine(items => new Set(items).size === items.length) }),
  z.strictObject({ status: z.literal('inferred'), intent: intentKindSchema }),
]);
export const authorizedActionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('clarify') }),
  z.strictObject({ kind: z.literal('acknowledge') }),
  z.strictObject({ kind: z.literal('disclose-contact'), field }),
  z.strictObject({ kind: z.literal('deny-contact'), field }),
  z.strictObject({ kind: z.literal('offer-alternative') }),
  z.strictObject({ kind: z.literal('present-objection'), id: identifier.optional() }),
  z.strictObject({ kind: z.literal('offer-next-step') }),
  z.strictObject({ kind: z.literal('offer-interview') }),
  z.strictObject({ kind: z.literal('ask-interview-question'), id: identifier.optional() }),
  z.strictObject({ kind: z.literal('transition'), event: eventName }),
]);
export const proposalSchema = z.strictObject({
  role, interpretation: interpretationSchema, action: authorizedActionSchema,
});
const command = { sessionId: sessionIdSchema, sequence: z.number().int().positive().max(1000) };
export const commandSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...command, type: z.literal('prepare') }),
  z.strictObject({ ...command, type: z.literal('begin') }),
  z.strictObject({ ...command, type: z.literal('student-turn'), text: z.string().min(1).max(3000)
    .refine(text => text.trim().length > 0) }),
  z.strictObject({
    ...command, type: z.literal('resolve-turn'), turnId: z.string().max(80), proposal: z.unknown(),
    confirmation: z.strictObject({ intent: intentSchema, politeClose: z.boolean().optional() }).optional(),
  }),
  z.strictObject({ ...command, type: z.literal('finish-call') }),
  z.strictObject({ ...command, type: z.literal('open-reflection') }),
  z.strictObject({ ...command, type: z.literal('finish-reflection') }),
  z.strictObject({ ...command, type: z.literal('continue-to-remediation') }),
  z.strictObject({ ...command, type: z.literal('complete') }),
  z.strictObject({ ...command, type: z.literal('abort') }),
]);
export type SessionState = 'SETUP' | 'BRIEFING' | 'RECEPTIONIST' | 'MANAGER' | 'INTERVIEW' |
  'CLOSING' | 'REFLECTION' | 'ASSESSMENT_PENDING' | 'REMEDIATION_PENDING' | 'COMPLETED' | 'ABORTED';
export type InterlocutorRole = z.infer<typeof role>;
export type ContactField = z.infer<typeof field>;
export type StudentIntent = z.infer<typeof intentSchema>;
export type ProviderProposal = z.infer<typeof proposalSchema>;
export type Interpretation = ProviderProposal['interpretation'];
export type AuthorizedAction = ProviderProposal['action'];
export type SessionCommand = z.infer<typeof commandSchema>;
export type StudentTurn = Extract<SessionCommand, { type: 'student-turn' }>;
export type TurnResolution = Extract<SessionCommand, { type: 'resolve-turn' }>;
export type ConfirmedObservation = NonNullable<TurnResolution['confirmation']>;
export type Criterion = CallCasePack['objectives'][number]['criterion'];
export type Rejection = 'malformed-proposal' | 'wrong-role' | 'contradictory-interpretation' |
  'unconfirmed-intent' | 'unauthorized-action';
export type Response = {
  turnId: string;
  role: InterlocutorRole;
  text: string;
  action: AuthorizedAction;
};
export type EvidencePayload =
  | { kind: 'student-utterance'; turnId: string; text: string }
  | { kind: 'interpretation'; turnId: string; reading: Interpretation }
  | { kind: 'observed-intent'; turnId: string; intent: StudentIntent['kind'] }
  | { kind: 'proposal-rejected'; turnId: string; reason: Rejection }
  | { kind: 'interlocutor-response'; response: Response }
  | { kind: 'contact-disclosed'; turnId: string; field: ContactField }
  | { kind: 'objection-presented'; turnId: string; objectionId: string; responseId: string }
  | { kind: 'interview-question-presented'; turnId: string; questionId: string; responseId: string }
  | { kind: 'state-transition'; from: SessionState; to: SessionState; cause: string; turnId?: string }
  | { kind: 'objective-achieved'; turnId: string; criterion: Criterion }
  | { kind: 'objective-opportunity'; turnId: string; criterion: Criterion }
  | { kind: 'objectives-finalized'; outcomes: ObjectiveOutcome[]; callOutcome: CaseTransition['outcome'] | null };

export type ObjectiveOutcome = {
  criterion: Criterion;
  status: 'achieved' | 'missed' | 'not-observed';
  evidenceId?: string;
};
export type SessionEvent = EvidencePayload & { id: string; sequence: number };
export type DispatchResult =
  | { accepted: false; reason: 'invalid-command' | 'wrong-session' | 'out-of-order' | 'invalid-state' | 'stale-turn' }
  | { accepted: true; turnId?: string; response?: Response; rejection?: Rejection };
