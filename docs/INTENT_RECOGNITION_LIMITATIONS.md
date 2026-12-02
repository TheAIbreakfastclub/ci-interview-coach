# J5 intent recognition limits

The deterministic provider uses anchored English forms and a limited vocabulary. It trims and normalizes case, whitespace, apostrophes and final punctuation. It recognizes a narrow contact read-back syntax. It does not correct spelling or apply broad fuzzy matching. Explicit known negative-policy acknowledgement is handled separately. Other negation goes to unknown. Detected compounds and competing requests are sent for clarification, including two fields of the same kind. Some contradictions fall into unknown rather than the more specific ambiguous category. Short assent such as bare “yes” does not authorize anything.

The labelled [synthetic corpus](../tests/fixtures/intent-labels.json) contains 54 utterances, including 36 intended single intents, 13 negative or deliberately unrecognized strings and five ambiguous strings. Run the existing native regression test to reproduce the metrics.

| Measure | Observed |
|---|---:|
| Correct single-intent candidates | 29 / 36 |
| False positives | 0 / 54 |
| False negatives | 7 / 36 |
| Clarification classifications | 25 / 54 (46.3%) |
| Explicit ambiguity labels retained | 4 / 5 |

A false positive is a candidate with no matching intended single-intent label. A false negative is a labelled single intent without its corresponding candidate. Clarification classification means unknown or ambiguous and excludes candidates declined by the user or denied by the harness. One contradictory utterance was marked unknown and still triggered clarification. The seven misses were F01–F07: unfamiliar requests, alternative phrasing, a spelling error, an unsolicited narrative answer and an indirect commitment.

The cohort is curated and includes grammar-aligned forms. These observations do not estimate results for authentic student language, accents or oral proficiency. An explicit out-of-role confirmation gate remains necessary. The simulator may request clarification for appropriate English and may require several confirmation steps. No interpretation is graded. A future adapter must preserve the same abstention and independent confirmation boundary.
