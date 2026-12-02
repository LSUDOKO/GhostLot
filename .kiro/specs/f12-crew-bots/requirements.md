# F12 Kiro Crew "Night Shift" bots: requirements

Source: docs/FEATURES.md F12, issue #13.

1. A scheduled Crew job SHALL pick the next queued city or lot, run the reader (index build or map reading), validate the result, and record it in a work ledger.
2. A weekly Crew job SHALL re-check EPA records for watched lots and report new or removed records (opening an issue only when something changed).
3. A conductor SHALL dispatch reader, validator and EPA matcher workers through the ledger; an item is tried at most 3 times and never redone once done.
4. The validator SHALL reject sheet indexes with editions after 1930 and readings that failed.
5. Bots SHALL never push to `main`; changes go to a branch and a pull request for a person to merge.
6. Model use SHALL stay within limits (at most 5 parallel readers; the API's daily model budget).

## Properties (fast-check)

- `nextItem` never returns done, running, or exhausted items, and picks the oldest.
- A sequence of conductor runs never redoes a done item and never exceeds the attempt cap.
