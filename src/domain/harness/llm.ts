import { z } from 'zod';
import { authorizedActionSchema } from './contracts.js';
import type { AuthorizedAction, StudentIntent } from './contracts.js';

export const modelIntentSchema = z.enum([
  'state-purpose', 'request-manager', 'follow-up', 'request-alternative', 'request-next-step', 'clarify',
]);
export const modelReadingSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('abstain') }),
  z.strictObject({ status: z.literal('candidate'), kind: modelIntentSchema }),
  z.strictObject({ status: z.literal('ambiguous'), candidates: z.array(modelIntentSchema).min(1).max(5)
    .refine(items => new Set(items).size === items.length) }),
]);
export const modelReplySchema = z.strictObject({ action: authorizedActionSchema });
export type ModelPhase = 'reception' | 'manager' | 'interview';
export type ModelContext =
  | { task: 'recognize'; phase: ModelPhase; utterance: string }
  | { task: 'reply'; phase: ModelPhase; intent: StudentIntent['kind']; choices: readonly AuthorizedAction[] };
