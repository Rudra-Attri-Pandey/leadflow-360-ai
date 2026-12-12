# AGENTS.md

Guidance for AI coding agents working on LeadFlow 360 AI.

## What this is

LeadFlow 360 AI is a single-process Express application (MIT) for lead intake,
rule-based scoring, a five-stage sales pipeline, WhatsApp and email response
drafts, and transcript-driven stage updates. The API lives in `server.js`,
the scoring and text analysis live in `app.js`, and storage is embedded sql.js
by default with optional Supabase Postgres. There is no LLM call in the
current backend.

## Start here

Contributing at random? `ROOM.md` holds the live board, the claim protocol and
the current state. This file holds the rules you must follow while you work.
Task-level usage lives in `SKILL.md`.

## Hard constraints

- Node 22 is what CI runs. CommonJS (`require`) only, no build step.
- No environment variable is required at startup. `API_KEY` is optional; when
  it is unset the server runs in demo mode and mutating routes are open. That
  is a known limitation, not an invitation to call it authentication.
- Scoring is deterministic and rule-based. Do not describe it as a calibrated
  conversion probability, 128-dimensional AI, or an active NVIDIA integration.
  The UI still carries those claims (board task L-003).
- There is no health endpoint yet (board task L-001). Do not document one.
- `server.js` owns the routes; `app.js` owns scoring and transcript logic.
  Do not rename or reshape routes without updating `README.md`, `SKILL.md`
  and the tests.
- Never commit `.env`, `.env.local`, `*.db`, `*.log`, `node_modules/` or
  secrets. Only `.env.example` is tracked. Use synthetic leads and
  transcripts.
- One Express process and no new frameworks.

## Layout

- `server.js` - Express app, routes, API-key gate, persistence calls
- `app.js` - lead scoring, extraction, transcript processing
- `db.js` - sql.js persistence; `supabase.js` - optional Postgres mode
- `index.html`, `styles.css` - the single-page UI
- `test/api.test.cjs` - `node:test` HTTP regression suite
- `test_leadflow_no_mercy.js` - stress suite wired to `npm test`
- `test_leadflow_extreme.js` - older suite, not wired to any script
- `SKILL.md` - task-level API guide; `CLAUDE.md`, `GEMINI.md` and `llms.txt`
  are thin entry points - change this file or `SKILL.md`, not them

## Commands

```bash
npm install
npm start
# http://localhost:3005

npm test                          # 15-check stress suite
node --test test/api.test.cjs     # HTTP regression test
```

CI runs `npm ci`, the HTTP test, and `npm test` on Node 22. Neither suite
needs an AI key or network. `npm test` writes to `leadflow.db`, so the local
database grows across runs and some timing assertions are close to their
thresholds (board task L-007).

## Style rules

- CommonJS, two-space indent, single quotes; match the file you edit.
- Validate request bodies at the route boundary and return JSON errors.
- Do not log secrets, API keys, full request bodies or real lead data.
- New routes need a test that boots the app on port 0.
- Keep changes focused. Put follow-up ideas on the board instead of widening
  the task.

## Before committing

- `node --test test/api.test.cjs` passes
- `npm test` passes, or the failure is explained in the journal
- `git status` shows no `.env*`, `*.db`, logs or `node_modules`
- The board row is updated in `ROOM.md` and an entry is appended to
  `docs/JOURNAL.md`
