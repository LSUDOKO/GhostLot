---
inclusion: always
---

# Git workflow

- Never push to `main` and never force-push. One feature = one branch (`feat/f01-address-search`) = one PR that closes its issue.
- Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), small commits.
- Commits made with Kiro carry the trailer in `.gitmessage` (`Co-authored-by: ...`). Use `git commit` with `commit.template` set, or add the trailer by hand.
- PR description: what and why, linked spec, screenshots or GIF, test evidence, Kiro features used, checklist ticked (template in `.github/pull_request_template.md`).
- Merge only when: CI green, `pr-reviewer` agent reviewed, every spec task done, docs updated. Then squash-merge, delete the branch, add a CHANGELOG entry.
- Tags after each milestone: v0.1.0 MVP (F1-F5), v0.2.0 Wow (F6-F8 + F11), v0.3.0 Extra (F9, F10, F12), v1.0.0 Launch.
