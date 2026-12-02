# F3 AI "Medium" (reading the map): requirements

Source: docs/FEATURES.md F3.

## User story

As a homebuyer, I see what each building near my lot was used for, read from the old map, with the exact piece of map each reading came from.

## Requirements (EARS)

1. WHEN a lookup finds coverage THE SYSTEM SHALL crop every covering pre-1931 sheet around the lot (about 1000 px, roughly one block, each way) from the Library of Congress IIIF service.
2. THE SYSTEM SHALL send each crop to Claude on Amazon Bedrock with the Sanborn legend and a strict JSON schema (label, category, material, stories, bbox, confidence).
3. THE SYSTEM SHALL validate model output with zod, and WHEN it fails the schema THE SYSTEM SHALL retry once, then report the sheet as not read.
4. THE SYSTEM SHALL show, for every detected use, the exact map crop it came from (LoC IIIF region of the item plus margin). No crop, no claim.
5. IF confidence < 0.6 THEN THE SYSTEM SHALL mark the item "uncertain" and exclude it from the score.
6. THE SYSTEM SHALL cache results per sheet, crop, prompt version and model, and never call the model twice for the same key.
7. WHEN Bedrock is not configured THE SYSTEM SHALL show the real crops, say that automatic reading is not set up, and make no claims.
8. THE SYSTEM SHALL take Bedrock credentials from environment variables only, never from a local AWS profile.
9. THE SYSTEM SHALL word results as history ("historically used for"), never as contamination.

## Properties (fast-check)

- The label -> category classifier is total.
- Bounding boxes from the model, after clamping, always lie inside the crop.
- Crops lie inside the sheet image and contain the lot.
- Footprints are closed rings; evidence regions lie on the image.
