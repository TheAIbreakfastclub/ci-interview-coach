import { z } from 'zod';
import { intentKindSchema, intentSchema } from './contracts.js';
import type { AuthorizedAction, InterlocutorRole, SessionState, StudentIntent } from './contracts.js';

const uncertain = z.strictObject({ status: z.literal('unknown') });
export const recognitionSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('candidate'), intent: intentSchema }),
  z.strictObject({ status: z.literal('ambiguous'), candidates: z.array(intentKindSchema).min(1).max(5).refine(items => new Set(items).size === items.length) }),
  uncertain,
]);
export type Recognition = z.infer<typeof recognitionSchema>;

export type InteractionInput = {
  turnId: string;
  text: string;
  role: InterlocutorRole;
  phase: SessionState;
  signal?: AbortSignal;
};

export type ProposalInput = InteractionInput & {
  reading: Recognition;
  confirmedIntent?: StudentIntent;
  allowedActions: readonly AuthorizedAction[];
};

export interface ConversationProvider {
  recognize(input: InteractionInput): Recognition | Promise<Recognition>;
  propose(input: ProposalInput): unknown | Promise<unknown>;
}

export type ConfirmationChoice = 'confirm' | 'decline' | 'confirm-interview-response';
