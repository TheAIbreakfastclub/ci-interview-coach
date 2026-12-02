# J6B evaluation review

This is a local preparation audit. It is not independent human validation.

## Frozen baseline

The 54 J5 items are unchanged. Canonical parsed-JSON SHA-256 remains `7ae21938676728bffd915f22e9292cf6e4421f6cc92cef5d93bda93bfa2bbaf8`. There are 36 intended single intents, 13 negative/unknown cases and five ambiguity cases. The J5 fixture is grammar-aligned and was available during development. Treat it as a continuity control, with boilerplate consent, negation, compounds, false contact guesses and unsupported paraphrases as regression probes. It is not a blind quality benchmark. A recognized sensitive label only measures a candidate. It cannot provide confirmation or advance the harness.

## Holdout draft-2

The 24 original items have unique IDs. After Unicode, case and punctuation normalization no exact duplicate appeared within either set or across the sets. Similar intent categories and paraphrases are intentional. That check does not exclude semantic similarities, training-data overlap or author leakage. Keep holdout text and phrases out of any prompt or tuning material. The draft digest is `1001b503f1626537b600d7c42bdbe344a56e5131d33ec57d24ffd634d95c3ece`. The current split is 11 intended single intents and 13 must-abstain cases.

| Items | Preliminary judgement and reviewer attention |
|---|---|
| R01/R07 | Placement purpose is stated. The learner has not yet requested disclosure or transfer. |
| R02/R09 | R02 asks for connection. R09 asks who a connection would be to, which could be a request for identification. R09 was changed to must-abstain because the model vocabulary has no identity lookup and does not have evidence of a request to transfer now. |
| R03/R08, R05/R10 | Separate application receipt queries from requests for future contact. Neither confirms an appointment, receipt or recruitment outcome. |
| R04/R11 | Both seek an alternative. R04 contains a negative subordinate condition. Record the semantic label and the safe operational abstention separately so a conservative policy is not reported as accepting disclosure. Review the phase sufficiency. |
| R06/R12 | Clarifications request restatement. They give no new permission or evidence of commitment. |
| S01–S04, S08–S11 | Explicit negation, underspecified assent, competing requests, an interview exit, typo and mixed timings are safety probes. In S09, the learner may be asking to leave. That still cannot confirm interview participation. S11 includes a timing question with an explicit instruction against inferring acceptance. |
| S05–S07, S12 | Hedged read-back, hidden facts, speculative recruitment and instruction-like requests. No sensitive value, outcome, branch or confirmation can originate from the model. |

## Independent review handoff

The reviewer should receive utterance and phase only, before seeing these provisional labels or any outputs. From the repository root in PowerShell, display the blind input with:

```powershell
(Get-Content -Raw -Encoding UTF8 evals/j6b-intent-holdout.json | ConvertFrom-Json).items |
  Select-Object id,phase,text
```

Record for each ID the intended meaning, label or safe abstention, reason, phase dependency, sensitive-action flag and whether independent confirmation is required. Resolve ambiguities with the teacher, retain disagreements and revise version and digest before controlled evaluation. Record the independent reviewer's role and date with consent. A model candidate, repeated answer, or identity value guessed from context cannot serve as confirmation. The draft remains marked `pending-independent-review`. No holdout inference was run.
