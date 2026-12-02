# Deterministic Conversation Harness

J4 provides an in-memory, provider-independent controller over the J2 corpus and J3 CasePacks. It adds no UI, intent classifier or assessment engine.

## Entry and trust boundaries

`ConversationHarness.start` validates the selected source set and picks one authored variant using the CasePack ID, version and seed. Parsed facts are held internally. Session IDs are caller-provided, stable for replay and must be unique for concurrent sessions. Snapshot and evidence results expose no mutable references to internal data. The student snapshot contains the lifecycle phase, current role, pending turn ID and public briefing. The provider turn view contains the submitted utterance, turn ID and current role. The local evidence view additionally records case/corpus versions and selected variant. Keep it private.

A command carries the session ID and next sequence number. One student utterance can be pending. A resolution carries the pending turn ID, an untrusted structured provider proposal and an optional independent confirmation. The caller must supply confirmation only from explicit structured student input or a trusted observation. Never promote the provider's inferred interpretation to confirmation. No natural-language interpretation is implemented. Both ambiguity and unknown readings get a controlled clarification. Inferred readings remain tagged as inferences. Invalid or contradictory proposals produce a safe clarification without granting their requested state change. Clarification and turn budgets may end the call. Wrong-session, stale, malformed command and sequence errors leave state and evidence unchanged.

The provider proposes a controlled action and speaker role. Free-form provider dialogue and values are outside the J4 contract. The harness renders short authored responses or an authorized current prompt. A selected objection or interview question can be requested without its ID, letting the harness resolve it without exposing future prompts to the provider. A supplied ID must match the next authorized record. The harness withholds guidance and example answers during calls. It checks the current state, selected variant, disclosure policy, trusted intent and prior offers before acting. Repetition only returns a previously disclosed, still-permitted field. Verified contact requires read-back of all applicable disclosed fields. Formatting differences for names and phone numbers are normalized. No external actions occur.

## State model

SETUP → BRIEFING → RECEPTIONIST. Only S2 can transfer to MANAGER, and only the enabled S2 variant can enter INTERVIEW after a manager offer and learner acceptance. A definitive refusal disallows further offers or advancement and can close respectfully. Authorized terminal CasePack edges lead to CLOSING. Voluntary ending, clarification cap and turn cap are separate lifecycle exits. Cancellation clears pending work and leads to ABORTED. Both COMPLETED and ABORTED are terminal.

CLOSING → REFLECTION → ASSESSMENT_PENDING. A caller can complete from ASSESSMENT_PENDING or continue to REMEDIATION_PENDING and complete there. The pending states are extension points and do not compute results. CLOSING represents an already ended live call and final evidence. No later lifecycle command retroactively changes the call facts.

## Evidence contract

Evidence IDs are session-scoped, sequence-monotonic and stable for identical inputs. The log distinguishes raw submitted utterances, provider readings, independently confirmed intent, rejected proposals, authorized text responses, disclosed fields, prompts actually emitted and validated transitions. Each presented prompt links to the response that contained it. “Emitted” means returned as an accepted response by this synchronous text harness. Future delivery acknowledgement belongs to the interaction layer.

An objective is achieved only on validated observation. For example, movement to CLOSING does not alone demonstrate a professional closing. Missed means an applicable opportunity was recorded without achievement. Not observed means no such basis was available. Abort does not penalize new incomplete objectives. Case outcomes are recorded separately from these observations. No assessment score, linguistic judgment or recruitment success is inferred. The log remains in memory. Treat raw learner utterances as private and do not forward local audit records to external tools.

## State-transition coverage matrix

Private QA with the J2/J3 validation inputs exercised **11/11 states**, **38/38 variants**, **52 terminal paths** and **87/87 variant-specific reachable CasePack edges**. Counts below are unique reachable variant-edge pairs, rather than total executions across paths.

| CasePack transition | From → to | Variants exercised |
|---|---|---:|
| verify-contact | RECEPTIONIST → CLOSING | 1 |
| use-alternative | RECEPTIONIST → CLOSING | 2 |
| verify-partial | RECEPTIONIST → CLOSING | 1 |
| acknowledge-no-disclosure | RECEPTIONIST → CLOSING | 3 |
| agree-callback | RECEPTIONIST → CLOSING | 5 |
| acknowledge-unavailable | RECEPTIONIST → CLOSING | 5 |
| transfer | RECEPTIONIST → MANAGER | 29 |
| agree-next-step | MANAGER → CLOSING | 24 |
| invite-interview | MANAGER → INTERVIEW | 6 |
| complete-interview | INTERVIEW → CLOSING | 6 |
| accept-refusal | MANAGER → CLOSING | 5 |

Lifecycle tests verified prepare/begin, reflection, both completion routes, cancellation from all nine nonterminal states, voluntary ending from each of the three active call states and the clarification/turn limits. All 34 objections and 12 questions were actually emitted in fixture runs with response IDs. Coverage establishes contract reachability and deterministic behavior for trusted fixture inputs. Teacher review and real learner-response validation remain separate.
