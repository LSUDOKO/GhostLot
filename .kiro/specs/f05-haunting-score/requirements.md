# F5 Haunting Score: requirements

Source: docs/FEATURES.md F5.

## User story

As a homebuyer, I get one clear, explainable number for my lot, with every reason behind it and what to do next.

## Requirements (EARS)

1. THE SYSTEM SHALL compute a score from 0 to 100 from the F3 readings: hazard category weight x proximity x years of use x confidence, with a boost when an EPA record matches (F4).
2. THE SYSTEM SHALL map the score to a level: calm (< 25), uneasy (< 50), haunted (< 75), cursed.
3. THE SYSTEM SHALL list every factor that contributes to the score, with its kind, label, distance, years, confidence, EPA match and points.
4. THE SYSTEM SHALL always show the disclaimer (`DISCLAIMER`) next to the score, including when there is no score.
5. IF a reading has confidence < 0.6 THEN THE SYSTEM SHALL not count it.
6. WHEN there is no map reading THE SYSTEM SHALL show no score rather than a score of 0.
7. THE SYSTEM SHALL show next steps: questions for the seller, how to get a Phase I ESA or soil test, and a link to state environmental agencies.

## Properties (fast-check)

- Monotonic: adding a hazard never lowers the score.
- Bounded: the score is an integer within 0..100.
- Distance: moving a hazard farther away never raises the score.
- Uncertain items (confidence < 0.6) never change the score or the reasons.
- Order-independent: shuffling the input gives the same result.
- Reasons are exactly the hazards that contribute.
