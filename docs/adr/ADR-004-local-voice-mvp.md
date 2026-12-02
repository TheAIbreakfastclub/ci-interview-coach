# ADR-004 — Product-first local voice MVP

Accepted by the project owner. The 300 MB cumulative and 110 MB incremental caps no longer apply. Measure free space before downloads and size the real peak, including caches and temporary copies. Preserve the existing 2 GB free-space floor and workspace isolation.

The qualification target is push-to-talk into English Moonshine Tiny ONNX in a persistent CPU WASM worker, with editable transcription and the existing deterministic harness. Speak validated turns using a verified local English system voice. Stop playback when capture starts and invalidate late results on cancellation or restart. Keep text usable independently. Cache only immutable hash-pinned assets, report cache size, support eviction and avoid repeated initialization. Learner audio and transcripts stay local and outside shared caches.

For systems with inadequate system playback, prioritize a separately qualified Kokoro English pack, including its voice and phonemizer notices and measured latency. Whisper and Sherpa-ONNX are alternatives for recognition if Moonshine misses real-device accuracy thresholds. Size is one compatibility input alongside latency, memory, rights and reliability.

Keep [ADR-003](ADR-003-hybrid-provider.md) for conditional local adaptive Qwen proposals. Use bounded context and measure actual input and output tokens when authorized. Preserve independent confirmation, deterministic fallback and evidence-based feedback from observed events. Qwen and additional voice artifacts require exact asset approval. First qualify the complete deterministic microphone-to-speaker path on physical devices.
