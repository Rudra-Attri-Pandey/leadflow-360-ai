# Journal

Append-only. One entry per visit, newest at the bottom. Date, worker, what
changed, and anything the next worker needs to know.

## 2026-12-12 - room opened, agent entry points added

Worker: OpenCode agent

- Added `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `llms.txt` and this journal.
- Added `ROOM.md` with 10 board rows.
- Added the pull request template and a short agent section in `README.md`.
- Corrected `SKILL.md`: `npm start` instead of `npm run dev`, and the stack
  no longer claims an active NVIDIA model. The backend has no LLM call; the
  README already said the scoring is deterministic.
- Verified: clean tree at `d059434`, CI green, `node --test
  test/api.test.cjs` passes 1/1, and `npm test` passes 15/15.
- Note: `npm test` writes to `leadflow.db`. The local file grew during this
  visit; it is ignored by git.

Next worker: L-001 (`/health`) and L-002 (metadata) are cheap. L-003 is the
honest one: the UI still advertises 128-dimensional AI scoring. L-007 matters
if the stress suite keeps flaking. Do not commit `.env`, `*.db` or logs.
