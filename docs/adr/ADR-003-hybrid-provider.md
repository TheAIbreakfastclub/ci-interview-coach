# ADR-003 — Hybrid deterministic and model-assisted orchestration

Status: accepted for mock-only J6A.

Keep the J4 harness as the sole authority for state, facts, roles, prompt selection and transitions. Use the existing provider port and an explicit registry. Normal sessions select the deterministic provider. The optional hybrid mock preserves existing deterministic interpretations and checks a bounded, minimized context only for compatible unknown inputs. A model reading is an inference. The learner or another trusted non-model source must independently confirm an actionable intent.

Separate semantic recognition and controlled response selection. A model cannot supply trusted read-back values, confirmation, roles, free-form reply text or a new action. Validated response selection is restricted to the current harness-provided action set. The harness independently validates the selected action and emits controlled dialogue. Timeout, invalid output and explicit abstention use the deterministic fallback. Cancellation aborts the pending request and discards late results.

J6A activates no real runtime or endpoint. Real inference requires J6B approval, an independent holdout review and qualification of exact artifact licences, resources, costs and data paths. Keep private corpus and utterances out of external providers. Preserve the deterministic zero-cost path.
