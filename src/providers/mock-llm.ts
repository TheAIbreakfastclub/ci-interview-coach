import type { ModelContext } from '../domain/harness/llm.js';

type Fixture =
  | { value: unknown; delayMs?: number }
  | { error: true }
  | { waitForAbort: true };

export class MockLlmTransport {
  #calls = 0;
  #aborts = 0;
  readonly #fixtures;

  constructor(fixtures: Partial<Record<ModelContext['task'], Fixture>>) {
    this.#fixtures = structuredClone(fixtures);
  }

  stats() { return { calls: this.#calls, aborts: this.#aborts }; }

  async respond(context: ModelContext, signal: AbortSignal): Promise<unknown> {
    this.#calls++;
    const fixture = this.#fixtures[context.task];
    if (!fixture) return null;
    if ('error' in fixture) throw new Error('Mock transport failure');
    if (signal.aborted) {
      this.#aborts++;
      throw new Error('Mock cancelled');
    }
    if ('waitForAbort' in fixture || fixture.delayMs) {
      await new Promise<void>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const abort = () => {
          if (timer !== undefined) clearTimeout(timer);
          signal.removeEventListener('abort', abort);
          this.#aborts++;
          reject(new Error('Mock cancelled'));
        };
        signal.addEventListener('abort', abort, { once: true });
        if (!('waitForAbort' in fixture)) {
          timer = setTimeout(() => {
            signal.removeEventListener('abort', abort);
            resolve();
          }, fixture.delayMs);
        }
      });
    }
    return 'value' in fixture ? structuredClone(fixture.value) : null;
  }
}
