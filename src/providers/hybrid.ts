import { modelReadingSchema, modelReplySchema } from '../domain/harness/llm.js';
import type { ModelContext } from '../domain/harness/llm.js';
import type { ConversationProvider, Recognition } from '../domain/harness/simulation.js';
import { deterministicProvider } from './deterministic.js';
import { recognitionContext, replyContext } from './llm-context.js';
import type { MockLlmTransport } from './mock-llm.js';

async function withinDeadline(transport: MockLlmTransport, context: ModelContext, deadlineMs: number,
  external?: AbortSignal): Promise<unknown> {
  if (external?.aborted) return null;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop: () => void = () => undefined;
  const expired = new Promise<null>(resolve => {
    stop = () => { controller.abort(); resolve(null); };
    timer = setTimeout(stop, deadlineMs);
  });
  external?.addEventListener('abort', stop, { once: true });
  try {
    return await Promise.race([transport.respond(context, controller.signal).catch(() => null), expired]);
  } finally {
    clearTimeout(timer);
    external?.removeEventListener('abort', stop);
  }
}

// There is deliberately no network transport in J6A.
export function createHybridMockProvider(transport: MockLlmTransport, deadlineMs = 100): ConversationProvider {
  if (!Number.isInteger(deadlineMs) || deadlineMs < 1 || deadlineMs > 30_000) {
    throw new Error('Invalid provider deadline');
  }
  return {
    async recognize(input): Promise<Recognition> {
      // Preserve established deterministic behavior, including ambiguity.
      const baseline = await deterministicProvider.recognize(input);
      if (input.signal?.aborted) return { status: 'unknown' };
      if (baseline.status !== 'unknown') return baseline;
      const context = recognitionContext(input);
      if (!context) return baseline;
      const parsed = modelReadingSchema.safeParse(
        await withinDeadline(transport, context, deadlineMs, input.signal),
      );
      if (input.signal?.aborted || !parsed.success || parsed.data.status === 'abstain') return baseline;
      return parsed.data.status === 'ambiguous'
        ? { status: 'ambiguous', candidates: parsed.data.candidates }
        : { status: 'candidate', intent: { kind: parsed.data.kind } };
    },
    async propose(input) {
      const safeInput = () => ({
        turnId: input.turnId, text: '', role: input.role, phase: input.phase,
        reading: { status: 'unknown' as const }, allowedActions: [],
      });
      if (input.signal?.aborted) return deterministicProvider.propose(safeInput());
      const fallback = () => deterministicProvider.propose(input);
      const context = replyContext(input);
      if (context?.task !== 'reply') return fallback();
      const parsed = modelReplySchema.safeParse(await withinDeadline(transport, context, deadlineMs, input.signal));
      if (input.signal?.aborted) return deterministicProvider.propose(safeInput());
      if (!parsed.success || !context.choices.some(action => JSON.stringify(action) === JSON.stringify(parsed.data.action))) {
        return fallback();
      }
      return deterministicProvider.propose({ ...input, allowedActions: [parsed.data.action] });
    },
  };
}
