# F10 Spoken guide ("The Caretaker"): requirements

Source: docs/FEATURES.md F10.

1. THE SYSTEM SHALL generate a short tour from the F1 editions, F3 readings, F4 EPA records and F5 score shown for the lot.
2. THE SYSTEM SHALL only narrate facts that exist in the evidence data: every line lists the evidence it came from; uncertain readings and non-hazards are not narrated.
3. THE SYSTEM SHALL word history as possibility ("can persist", "may have left"), never contamination as fact, and end with the disclaimer.
4. WHEN there is no map reading THE SYSTEM SHALL say so and not guess.
5. THE SYSTEM SHALL always show captions (the full script), highlight the line being spoken, and announce it to screen readers.
6. THE SYSTEM SHALL speak the tour on request (Amazon Polly when AWS is configured; the browser's speech synthesis otherwise) and offer Stop.

## Properties (fast-check)

- Only narrates facts that exist in the evidence (labels, years, categories, EPA records, score), and every year mentioned outside a quoted label is an edition or a narrated use's year.
- Never states contamination as fact.
