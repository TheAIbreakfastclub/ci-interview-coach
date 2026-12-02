import type { ConversationProvider } from '../domain/harness/simulation.js';
import { deterministicProvider } from './deterministic.js';
import { createHybridMockProvider } from './hybrid.js';
import type { MockLlmTransport } from './mock-llm.js';

export type CapabilityObservations = {
  webGpu?: boolean;
  webAssembly?: boolean;
  localRuntimePresent?: boolean;
  workspaceBytes?: number;
  freeBytes?: number;
};
export type ProviderName = 'deterministic' | 'mock' | 'browser-webgpu' | 'browser-wasm' |
  'existing-local-runtime' | 'external';

export function observePlatformCapabilities(): CapabilityObservations {
  return {
    ...(typeof navigator === 'undefined' ? {} : { webGpu: 'gpu' in navigator }),
    webAssembly: typeof WebAssembly !== 'undefined' &&
      WebAssembly.validate(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0)),
  };
}

export class ProviderRegistry {
  readonly #mock: ConversationProvider | undefined;

  constructor(transport?: MockLlmTransport, deadlineMs?: number) {
    this.#mock = transport ? createHybridMockProvider(transport, deadlineMs) : undefined;
  }

  capabilities(observed: CapabilityObservations = {}) {
    const { workspaceBytes, freeBytes } = observed;
    const validSize = (value: number | undefined): value is number =>
      value !== undefined && Number.isSafeInteger(value) && value >= 0;
    const budget = validSize(workspaceBytes) && validSize(freeBytes)
      ? Math.max(0, Math.min(300_000_000 - workspaceBytes, freeBytes - 2_000_000_000))
      : null;
    return {
      enabled: { deterministic: true, mock: this.#mock !== undefined },
      observed: {
        webGpu: observed.webGpu ?? null,
        webAssembly: observed.webAssembly ?? null,
        localRuntimePresent: observed.localRuntimePresent ?? null,
        additionalBudgetBytes: budget,
      },
      disabled: ['browser-webgpu', 'browser-wasm', 'existing-local-runtime', 'external'] as const,
    };
  }

  resolve(requested: ProviderName): ConversationProvider {
    return requested === 'mock' && this.#mock ? this.#mock : deterministicProvider;
  }
}
