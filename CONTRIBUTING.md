# Contributing

Thanks for helping. GhostLot is spec-driven: every feature starts as a Kiro spec, core logic is property-tested, and
every AI claim must show the map crop it came from.

## Setup

Node 22 or newer (`engines` in `package.json`; CI uses 22).

```bash
git clone https://github.com/LSUDOKO/GhostLot.git
cd GhostLot
npm install
cp .env.example .env.local   # optional: the app runs without keys, it just makes no AI claims
npm run dev                  # http://localhost:3000
```

Without `GROQ_API_KEY` or AWS credentials the history panel shows the real map crops and no claims. Never commit
`.env.local` or any real key (see `SECURITY.md`).

## Checks

Run these before you open a pull request. CI runs the same ones (`.github/workflows/ci.yml`).

| Check                    | Command                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Lint                     | `npm run lint`                                                                                                           |
| Types                    | `npx tsc --noEmit` (CI runs `npm run typecheck`, which also generates Next route types and checks `scripts/night-shift`) |
| Unit + property          | `npx vitest run`                                                                                                         |
| Property only            | `npm run test:pbt`                                                                                                       |
| Formatting               | `npm run format:check` (fix with `npm run format`)                                                                       |
| All of the above + build | `npm run ci`                                                                                                             |
| End to end               | `npm run e2e` (builds the app; slow)                                                                                     |

See `TESTING.md` for what each layer covers.

## Spec first

1. Branch from `main`: `feat/f13-short-name`, `fix/...`, `docs/...`. Never push to `main`.
2. Read `.kiro/steering/` (product, tech, structure, data ethics, Sanborn legend, testing, git workflow).
3. Add a spec under `.kiro/specs/fNN-short-name/` before writing code: `requirements.md`, `design.md` (with
   correctness properties) and `tasks.md`. Copy the shape of an existing one, e.g. `.kiro/specs/f01-address-search/`.
4. Write the fast-check properties for core logic first (in `src/core/`), then the code.
5. Open a pull request with the template (`.github/pull_request_template.md`): link the spec and paste test evidence.

## Commit style

[Conventional Commits](https://www.conventionalcommits.org/), as in `git log`:

```text
feat: F7 area sweep of schools, daycares, playgrounds and parks (#29)
feat(vr): time machine that rebuilds old city blocks from Sanborn map colours (#41)
fix(history): evidence shows the crop the model read (#47)
docs: judges' guide, brand kit, claims checked against the code (#46)
chore: update dependencies and Dependabot rules (#35)
```

Pull requests are squash-merged, so the PR title becomes the commit on `main` with its number. If Kiro helped, run
`git config commit.template .gitmessage` to add its co-author trailer.

## Rules

- Only Sanborn editions from 1930 or earlier.
- Every AI claim shows its map crop; output that fails the schema is shown as not read, never guessed.
- The disclaimer appears next to every score.
- No mock data in the product (tests may mock).
- No personal data about residents (`redactPrivate`).
- No secrets in git.

By contributing you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
