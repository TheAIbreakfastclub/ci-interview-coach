# J6B preparation — Feasibility and compliance review

**Status**. Preparation complete. **NO-GO for real model execution** pending explicit authorization and evidence.

## Verified

- Both working directory and Git root matched the authorized CI Interview Coach repository. No unrelated repository was accessed. The deterministic provider is still the default, with no network inference transport or automatic billing. No repository scraping, model download, installation, inference, commit or publication occurred. The project incurred no direct service fee in this preparation.
- Updated AGENTS.md with standing rules for zero additional cost, permitted source research, separate licence checks, privacy and limitations of compliance claims. Named documentation pages, artifact metadata and platform terms were consulted without copying material.
- Audited the frozen baseline, preserving the canonical digest and all 54 entries. A separate review of the 24 draft entries found no normalized exact overlap and corrected the provisional R09 label. The split is 11 intended single intents and 13 must-abstain. Independent human review is pending. [Evaluation review](../J6B_EVALUATION_REVIEW.md).
- `npm run check` passed. Strict typecheck, import boundaries, 30 tests and the Vite build passed. Deterministic baseline remained 29 correct single-intent candidates, 0 false positives, 7 false negatives and 25 clarification classifications on 54 synthetic utterances. No model evaluation was run. Git ignore/index checks passed, and the public output contains only the static page.

## Licence evidence, assumptions and unresolved issues

Original SmolLM2-Instruct lists Apache-2.0. The ONNX conversion file reports about 117 MB and publishes a SHA-256, which was read as metadata. Conversion permission, exact tokenizer identity and grant, notices and applicable dataset rights remain open. No qualified runtime distribution or third-party artifact has been adopted. The review does not certify legal compliance.

Measured workspace sample is 164,132,414 logical bytes, with 2,879,016,960 free on C:. The remaining workspace budget is about 135.87 MB. Weight bytes and original tokenizer proxies leave about 16.76 MB before the runtime, WASM, archives, caches and temporary files. Two copies of the weights alone exceed the available envelope. The full single-copy footprint, browser WebGPU, heap/VRAM usage, conversational quality and latency remain unverified. [Compliance matrix and complete-footprint analysis](../J6B_FEASIBILITY_COMPLIANCE.md).

Keep deterministic execution as the zero-additional-direct-cost reference. Before any real model work, obtain independent label review, exact artifact rights, an offline data path, bounded peak footprint and explicit owner approval. Do not select a smaller model solely on file size. The [updated plan](J6B_EVALUATION_PLAN.md) records the qualification gates.
