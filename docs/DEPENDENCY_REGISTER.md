# Dependency and licence register

J0 selects no dependency. The software labels in BENCHMARK_GITHUB.md and INTELLECTUAL_PROPERTY_REGISTER.md describe upstream references. No exact package, model, voice or CI action has been admitted.

| Decision point | Candidates or alternatives | Evidence needed before approval |
|---|---|---|
| J1 build/types and frontend | Installed Node/npm baseline; strict TypeScript and minimal static build or Vite; React deferred unless justified | Exact Node/npm support, package/artifact licences, lockfile, redistribution and transitive review, clean build size/disk and zero billing |
| J1 schema/tests | Native assertions and handwritten validation or schema library; unit tooling; Playwright or existing browser compatibility path | Exact licences, notices, browser binaries/download size and rights, dependency tree and reproducible local CI equivalent |
| J1 CI/distribution | Local commands and optional standard GitHub Actions/Pages | Exact actions pinned by commit, terms and billing limits, origin boundaries; local users require no account |
| J6 text inference | Transformers.js, WebLLM or llama.cpp adapter | Pinned compatible tokenizer, weights and quantization provenance, separate model rights, data path, storage/RAM, schema fidelity and no account |
| J10 audio | OS/browser capabilities, whisper.cpp, Transformers.js, sherpa-onnx, VAD, Kokoro, Piper | Licence and copyright for code, weights, data and each voice. Audit browser vendor network behavior, permissions, dependencies and measurable footprint. |
| Research only | HF Speech-to-Speech, Pipecat, LiveKit Agents | Concepts only. A dependency proposal would require separate justification, rights review and full no-cost local topology. |

For every proposed exact revision record upstream and distribution URLs, SHA-256, version, SPDX and copyright, source/notice obligations, commercial and non-commercial terms, redistribution and compatibility, transitive versions and SBOM, known vulnerabilities, network endpoints and retention, storage/bandwidth, fees and approval. Exclude ambiguous artifacts. Review any GPL component's distribution and corresponding-source duties before adoption. Keep Apache notices when applicable and evaluate patent terms. CC BY 4.0 suits eligible original educational material and documentation. Creative Commons recommends software licences for code, including for source-specific terms and patents. Consider MIT or Apache-2.0 subject to owner approval. Do not change any project licence or apply it to third-party material. [Creative Commons guidance](https://creativecommons.org/faq/#can-i-apply-a-creative-commons-license-to-software).

## J1B preflight outcome

The registry confirmed all nine proposed direct versions and declared MIT licences except TypeScript (Apache-2.0). Each published metadata record includes integrity and declares no install lifecycle script. This declaration does not verify the exact distributed notices or transitive scripts. The proposed Vite and Vitest versions are blocked by applicable upstream advisories and the existing Node baseline predates relevant security updates. No dependency was installed. See the [J1B report](milestones/J1B_REPORT.md) for affected versions, replacement candidates and remaining verification.

R1 reviewed Vite 7.3.8, Vitest 4.1.12 and Node 22.23.5 as remediation candidates. The metadata-only npm resolver failed before producing a lockfile. Transitive versions, notice obligations, peer resolution and security audit remain open. The combined scratch and portable runtime projection exceeds the disk ceiling. See [R1 result](milestones/J1B_REPORT.md#r1--remediation-authorized-installation-blocked-by-resolution-and-disk-budget).

R2 verified the official Node.js 22.23.5 x64 archive SHA-256 and executed Node and bundled npm 10.9.9 exclusively from the ignored project-local runtime. No candidate npm package was installed and the guarded resolution produced no lockfile. The [R2 result](milestones/J1B_REPORT.md) records measured disk use, evidence limits and a lighter proposal for approval.

R3 qualified the npm v3 lockfile with Vite 7.3.8, Zod 4.6.7, React/React DOM 19.2.7, TypeScript 5.9.3 and the native test runner from portable Node 22.23.5. The final npm audit reported zero known findings. Registry licence and integrity metadata covered 74 locked entries. Twenty-four Windows-applicable archives were independently SHA-512 checked and notices reviewed. esbuild 0.28.2 supplies the MIT notice applicable to its Windows x64 binary. All lifecycle scripts were disabled. Exact versions and integrity are in the [lockfile](../package-lock.json). See [J1B evidence](milestones/J1B_REPORT.md).

## J6B preparation gate

No inference dependency, runtime or weights were adopted. The ONNX q4f16 artifact is reported at 117 MB; the tokenizer sizes are proxies from the original release, with conversion identity and terms open. The exact browser JS package, transitive graph, WASM or JSEP binary, download archives, caches and temporary peak remain unbounded. Existing Ollama was detected only on PATH. The MLC 273 MB and official GGUF 639 MB artifacts alone exceed current headroom. See [verified facts, rights and footprint](J6B_FEASIBILITY_COMPLIANCE.md). Real execution is NO-GO.

Proposed Voice MVP recovery pins vosk-browser 0.0.8 and Vosk Small English en-us-0.15, pending authorization and exact artifact checks. See [recovery plan](VOICE_MVP_RECOVERY_PLAN.md).

Controlled Vosk qualification (2026-12-02) rejected adoption of the exact vosk-browser 0.0.8 release. See the [artifact, licence, notice and advisory evidence](VOICE_MVP_QUALIFICATION_REPORT.md). The approved archives remain in ignored private scratch.
