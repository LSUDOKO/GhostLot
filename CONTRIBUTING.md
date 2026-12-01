# Contributing

1. Branch from `main`: `feat/f01-address-search`, `fix/...`, `docs/...`. Never push to `main`.
2. Read `.kiro/steering/` and the spec in `.kiro/specs/` for your feature.
3. Write fast-check properties for core logic first, then the code.
4. Commit with [Conventional Commits](https://www.conventionalcommits.org/). Run `git config commit.template .gitmessage` to add the co-author trailer when Kiro helped.
5. Run `npm run ci` locally, then open a PR using the template. CI must be green.

Rules: only Sanborn editions from 1930 or earlier; every AI claim shows its map crop; the disclaimer appears next to every score; no mock data; no secrets in git.
