import { z } from 'zod';

const text = z.string().trim().min(1).max(300);
const version = z.string().regex(/^\d+\.\d+\.\d+$/);
const personName = z.string().regex(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
const host = '[a-z0-9]+(?:-[a-z0-9]+)*\\.example';
const email = z.string().regex(new RegExp(`^[a-z0-9]+(?:[.-][a-z0-9]+)*@${host}$`));
const portal = z.string().regex(new RegExp(`^https://${host}/apply$`));
const phone = z.string().regex(/^01632 960\d{3}$/);
const policy = z.enum(['on-request', 'withheld']);
const outcome = z.enum([
  'verified-contact', 'approved-channel', 'partial-contact', 'no-disclosure',
  'callback-agreed', 'manager-unavailable', 'next-step-agreed', 'interview-completed',
  'respectful-refusal',
]);
const criterion = z.enum([
  'state-purpose', 'verify-contact', 'verify-partial-contact', 'identify-approved-channel',
  'acknowledge-limit', 'agree-next-step', 'respond-to-interview', 'respect-refusal',
  'close-professionally',
]);
const stage = z.enum(['reception', 'manager', 'interview', 'closed']);
const event = z.enum([
  'verify-contact', 'use-alternative', 'verify-partial', 'acknowledge-no-disclosure',
  'agree-callback', 'acknowledge-unavailable', 'transfer', 'agree-next-step', 'invite-interview',
  'complete-interview', 'accept-refusal',
]);
const family = z.enum([
  'cooperative', 'restricted-contact', 'website-only', 'partial-contact', 'manager-unavailable',
  'application-missing', 'under-review', 'optional-interview', 'reluctant-host', 'definitive-refusal',
]);
const actor = z.strictObject({ name: personName, responsibility: text });
const sourceRef = z.strictObject({
  sourceId: z.string().regex(/^SRC-[A-Z-]+$/), page: z.number().int().positive().optional(),
});
export const casePackSchema = z.strictObject({
  id: z.string().regex(/^(?:S[12]-\d{3}|ENG-[A-Z0-9-]+)$/),
  version, scenario: z.enum(['S1', 'S2']), family,
  publication: z.enum(['withheld', 'engineering-fixture', 'authorized']),
  sources: z.array(sourceRef),
  objectives: z.array(z.strictObject({ criterion, mandatory: z.boolean(), purpose: text })).min(2),
  company: z.strictObject({
    name: z.string().regex(/^[A-Z][a-z]+ [A-Z][a-z]+$/),
    sector: z.enum(['wholesale', 'logistics', 'retail', 'manufacturing', 'business-services']),
    size: z.enum(['micro-enterprise', 'SME']), country: z.literal('United Kingdom'),
    domain: z.string().regex(new RegExp(`^${host}$`)),
  }),
  briefing: z.strictObject({ task: z.enum(['first-contact', 'application-follow-up']) }),
  hidden: z.strictObject({
    receptionist: actor, manager: actor,
    managerAccess: z.enum(['not-applicable', 'unavailable', 'available']),
    applicationStatus: z.enum(['not-applicable', 'unknown', 'not-found', 'under-review', 'rejected']),
    contact: z.strictObject({
      email, phone,
      disclosure: z.strictObject({ name: policy, email: policy, phone: policy }),
      alternative: z.discriminatedUnion('kind', [
        z.strictObject({ kind: z.literal('generic-email'), address: email }),
        z.strictObject({ kind: z.literal('website'), address: portal }),
      ]).nullable(),
    }),
  }),
  variants: z.array(z.strictObject({
    id: z.string().regex(/^V\d{2}$/),
    objectionId: z.string().regex(/^O\d{2}$/).nullable(),
    interviewQuestions: z.array(z.string().regex(/^Q\d{2}$/)).max(4),
  })).min(1),
  transitions: z.array(z.strictObject({
    event, from: stage, to: stage,
    when: z.enum(['always', 'interview-enabled']),
    observes: z.array(criterion), outcome: outcome.optional(),
  })).min(1),
  difficulty: z.strictObject({
    level: z.enum(['A2', 'B1', 'B2']), maxClarifications: z.number().int().min(1).max(4),
  }),
  alternativeOutcomes: z.array(outcome),
  closing: z.strictObject({
    criterion: z.literal('close-professionally'), stopAfterRefusal: z.literal(true),
    maxTurns: z.number().int().min(8).max(20),
  }),
});
export const casePackSetSchema = z.strictObject({ version, packs: z.array(casePackSchema).min(1) });
export type CallCasePack = z.infer<typeof casePackSchema>;
export type CasePackSet = z.infer<typeof casePackSetSchema>;
export type CaseVariant = CallCasePack['variants'][number];
export type CaseTransition = CallCasePack['transitions'][number];
