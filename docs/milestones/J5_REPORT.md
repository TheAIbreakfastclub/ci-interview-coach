# J5 — Private deterministic text simulator

**Status**. J5 is complete in the private workspace. J6 awaits explicit authorization.

## Delivered

- Created a local English text provider using a conservative, finite grammar and a modality-neutral, replaceable provider port. The session controller asks for independent confirmation and the J4 harness revalidates every action. Unknown and ambiguous requests clarify without exposing expected answers.
- Added a private terminal prototype with scenario and case selection, public briefing, seeded replay, free text, interlocutor display, end-call and restart controls, reflection, and a summary of observable events. The independent interview-response marker is available only for unknown input during an active interview. It does not claim semantic recognition or assess the response.
- Added 54 labelled original utterances and end-to-end tests, plus [exact launch and test commands](../SIMULATION_ENGINE_SPEC.md#launch-and-verify) and [recognition limits](../INTENT_RECOGNITION_LIMITATIONS.md).

## Verified

- `npm run check` passed using the approved portable Node runtime. Strict typecheck, import boundary checks, all 24 native tests and the Vite build passed.
- The end-to-end text test completed 52 closing routes across all 38 authored variants. It counted 47 objection presentations across those routes and 12 interview question presentations. Replays exercised S1 full and partial read-back, alternative routes, S2 callbacks, transfer, refusal and an optional interview. Negative tests covered rejected confirmation, negation, multiple requests, false positive controls, incorrect contact values, cancellation, stale work after restart or termination, and evidence provenance.
- Labelled fixture result: 29 correct single-intent candidates out of 36, zero false positives in 54 samples, seven false negatives out of 36 intended single intents, and 25 clarification classifications out of 54 (46.3%). Of five ambiguous inputs, four retained that label and one became unknown. The latter was still sent for clarification.
- Ran the exact private terminal launcher with synthetic stdin. Scenario selection, dialogue, S2 transfer, restart, reflection and ending during a pending confirmation worked. This establishes local terminal behavior, separate from browser or student usability.
- The production build contained only the 345-byte `dist/index.html`. The negative build guard passed. Private corpus/CasePacks remain ignored and absent from the Git index. The lockfile digest is unchanged. The sampled logical workspace increment was 164,132,414 bytes with 2,541,228,032 bytes free on C:. The terminal launcher left no compiled simulator scratch directory after exit.

## Limits and next gate

Grammar-aligned synthetic examples have limited external validity. The current provider abstains on many legitimate formulations and needs a separate confirmation step. It does not evaluate English or oral proficiency. No assessment engine, remediation, LLM calls, audio or public distribution were added. Existing rights restrictions apply.

**CONDITIONAL GO for J6 in the private workspace**, after explicit authorization. Preserve the observed-versus-inferred evidence boundary, measure realistic language separately and qualify any optional provider's cost, rights and data path before integration.
