# Text-first architecture

ADR-001 established the text-first sequence. The private implementation now includes a tested deterministic browser MVP built with strict TypeScript. Speech is capability-gated and local. The public Pages candidate is an independent static directory. See [delivery boundaries](DELIVERY.md).

```mermaid
flowchart LR
  UI[Accessible text interface] --> Session[Local session controller]
  Voice[Future speech adapters] -.-> Session
  Session --> Harness[Deterministic conversation harness]
  Pack[Versioned case pack and knowledge] --> Harness
  Harness <--> Policy[State machine, objections and skills]
  Harness <--> Provider[Deterministic or qualified LLM provider]
  Harness --> Evidence[Session evidence]
  Evidence --> Assessment[Assessment and remediation]
  Assessment --> UI
```

## Domain authority

Use a pure reducer over typed events and a seeded, versioned case selection policy. The harness selects the interlocutor, allowed speech act, case facts, objection and disclosure policy. A provider can suggest an interpretation or bounded wording. It receives a minimized view and has no state writes, network tools or discretion to disclose facts. The harness validates the proposal structurally and against authorized IDs before committing the turn. Use fixed templates for sensitive facts and role changes. Treat free-text semantic checking as fallible. Invalid output, timeout and cancellation leave prior state intact and trigger a deterministic clarification or retry. A session/turn generation ID prevents stale asynchronous outputs from committing after cancellation, restart or modality change.

| Phase | Authorized paths |
|---|---|
| Briefing | S1 or S2, seeded facts and hidden branch, start at receptionist |
| S1 reception | Contact request, permitted incremental disclosure, clarification, verification, authorized alternative, close. No manager or interview. |
| S2 reception | Verify purpose, offer callback/message if unavailable, or explicitly transfer to available manager |
| S2 manager | Request fresh introduction, handle application status coherently, optionally enter brief interview, agree next step or close |
| Closing | End naturally or on learner request, then optional reflection, feedback and a retry of an encountered skill |

Corpus validation preserves the 34 objection and 12 question IDs and maps each to compatible roles and states. Record exposure only after display or confirmed delivery. Preserve CROC as the learner's own Contact, Reason, Objective and Conclusion. Accept appropriate alternatives and respectful refusal, and keep answer guidance until a genuine attempt and permitted help or debrief. Keep work-placement facts page-referenced and approved. Distinguish institutional rules, teacher instructions, possible assignments and the student's stated skills. Keep factual uncertainty explicit.

## Contracts and state

- `CallCasePack` carries schema and resource versions, scenario ID, seedable branch rules, fictional company/contact facts, fact provenance, roles, authorized acts and accessible objectives.
- `LearnerTurn` carries session and turn IDs, text, modality and provenance. Future unconfirmed speech transcripts remain uncertain. Commit learner revisions explicitly and preserve evidence linkage.
- `ConversationProvider.generateTurn(view, signal)` returns a typed proposal with allowed IDs and optional candidate text. Capability metadata declares local/remote, context, structured output, cancellation and artifact version. SIMULATED uses deterministic intent rules, templates and clarification. Generative local text expands wording and contextual follow-up within the same policy.
- `EvidenceEvent` carries immutable session-local event and turn IDs, source, resource/provider/rubric versions, permitted objective and validated observation. Assessment references existing evidence IDs, with uncertainty, exact excerpts when reliable and descriptive status. Unavailable goals and unvisited branches are inapplicable. Reception disclosure alone does not demonstrate comprehension. Feedback prioritizes observed behaviors and a retry of an actual objection, with comparable before/after evidence. Text cannot support acoustic judgments.
- Future interfaces only. `STT.transcribe(frames: AsyncIterable<AudioFrame>, options, signal): AsyncIterable<TranscriptEvent>` emits partial/final text and optional uncertainty. `VAD.segment(frames, options, signal): AsyncIterable<VoiceBoundary>` emits provisional time-based boundaries. `TTS.synthesize(utterance: AuthorizedUtterance, voiceId, signal): AsyncIterable<AudioChunk>` yields playback chunks. Frame contracts carry timestamps and audio format. A future adapter controller owns permissions, capture, playback and interruption. Interim speech events never advance domain state.

## Deployment and degradation

Static assets and an optional offline cache support local processing. Evaluate optional GitHub Pages distribution and a locally served static build with no user account. Measure first-load asset cost and offline reload. Keep authorized public packs separate from local teacher packs. All client-bundled data is inspectable. Do not promise confidential answers can be shipped with a static build. Keep sessions in memory by default, with explicit bounded export and deletion if approved. Start with one codebase. Compare minimal browser stack and component framework during J1. Consider local desktop LLM only as an optional adapter at J6, with a localhost-only security contract. Hosted inference and server orchestration add privacy, availability and cost dependencies and are outside the baseline. J10 compares browser local, desktop local and lightweight voice while retaining text on devices without WebGPU.

## Engineering baseline

Proposed layout includes `src/domain`, `src/harness`, `src/providers`, `src/assessment`, `src/session`, `src/ui`, `resources`, `tests`, `evals`, `scripts`, `docs/adr` and `docs/milestones`. Keep authorized resources versioned with schemas and source IDs. Track migrations and reject incompatible imports explicitly.

J1 qualifies a pinned toolchain and lockfile, clean builds, dependency notices and minimal-permission CI with Actions pinned by SHA. Plan a bilingual README, install/run instructions that are exercised, CONTRIBUTING, SECURITY, CHANGELOG, licence scope, third-party notices and citation metadata. CI exercises pure reducer invariants, schema validation, deterministic seeded case coverage, provider contract and cancellation integration, static build and browser smoke. Add adversarial fixtures, keyboard/screen-reader manual checks alongside automated accessibility, evidence integrity and offline/network checks as features land. J9 verifies responsive layout, WCAG 2.2 AA target, resource-budget regressions on pinned fixtures and cold/warm runs. J12 verifies build contents and clean-checkout reproduction. Model integrations need exact artifact digest, upstream revision, quantization, settings and independently reviewed rights.
