# The Room

This repo is a room, not a queue assigned to anyone. Workers - human or AI -
arrive at random intervals, take one piece of work, finish it, and leave the
room ready for the next arrival.

No meetings, no assignment, no schedule. The board is the only coordination.

## Where the project stands

Updated 2026-12-12.

- Version 1.0.0 in `package.json`; Express 4.21, Node 22 in CI, CommonJS,
  no build step.
- CI is green on `main` at `d059434`: `npm ci`,
  `node --test test/api.test.cjs`, then `npm test`.
- Two suites exist. The HTTP test checks validation and startup. The stress
  suite runs 15 checks and passed 15/15 on 2026-12-12. `npm test` writes to
  the persistent `leadflow.db`, so counts grow across runs and the timing
  checks sit close to their thresholds.
- There is no health endpoint. The route table is `/api/leads`,
  `/api/leads/ingest`, `/api/leads/:id/stage`, `/api/leads/:id/transcript`,
  `/api/leads/:id` and a catch-all `GET *` that serves the SPA.
- `API_KEY` is optional. When unset the server warns and runs in demo mode
  with mutating routes open. That is not authentication.
- Scoring in `app.js` is deterministic and rule-based. There is no LLM call.
  The README says so; the UI and `SKILL.md` still claim 128-dimensional AI
  scoring and an NVIDIA model. Tracked as L-003.
- Storage is embedded sql.js (`leadflow.db`) by default, or Supabase Postgres
  when both Supabase variables are set. Responses carry `X-Storage-Tier`.
- `package.json` still points at `voidreformer/leadflow-360-ai`; 4 Dependabot
  PRs are open.
- Rules: `AGENTS.md`. Task-level API guide: `SKILL.md`. Visit history:
  `docs/JOURNAL.md`.

## The board

Take one `open` task per visit. Do not start a second one in the same visit.

Sizes: **S** one sitting, **M** a long sitting, **L** needs a plan or several
sittings.

| ID | Task | Done when | Size | Status |
| --- | --- | --- | --- | --- |
| L-001 | Add `GET /health` | Returns `{ ok, store }`; covered by an HTTP test | S | open |
| L-002 | Fix stale `voidreformer` metadata | `package.json` repository, bugs and homepage point at `Rudra-Attri-Pandey/leadflow-360-ai` | S | open |
| L-003 | Reconcile the 128-dimension AI claims | UI copy and `SKILL.md` match the deterministic heuristic in `app.js`; no active-NVIDIA claim | M | open |
| L-004 | Triage the Dependabot backlog | 4 open PRs merged or closed with a reason; CI green | M | open |
| L-005 | Write `docs/API.md` from the routes | Every route, auth behavior, storage tier and error shape documented | M | open |
| L-006 | Test the 404 and error shape | Unknown API route and thrown handler return consistent JSON, distinct from the SPA fallback | S | open |
| L-007 | Make `npm test` deterministic | Each run uses a fresh temporary database; timing and count assertions no longer depend on prior runs | M | open |
| L-008 | Wire or retire `test_leadflow_extreme.js` | It runs under a named script, or is archived with a note | S | open |
| L-009 | Document what `API_KEY` protects | README and `SKILL.md` list which routes are gated and what demo mode leaves open | S | open |
| L-010 | Document storage tiers in the README | sql.js vs Supabase, `X-Storage-Tier` and demo durability are explained together | S | open |

### Ideas without a shape yet

Turn one of these into a board row before starting it.

- Split `server.js` and `app.js` into routes, scoring and transcript modules
  without changing URLs.
- A fixture with synthetic leads and transcripts for both suites.
- A readiness check that reports Supabase connectivity, not just process up.

## How to take a task

1. Read `AGENTS.md`, and the `SKILL.md` section for the route you will touch.
2. Pick one `open` row.
3. Claim it in its own commit: change the status to
   `claimed by <name> at <YYYY-MM-DD HH:MM UTC>`, then push that commit before
   you start. If the push is rejected, `git pull --rebase`; if the row is no
   longer yours, pick another task.
4. Work on a branch named `task/<id>-<short-name>`.
5. Run the checks in `AGENTS.md`: the HTTP test and `npm test`.
6. Open a PR. In the same PR, mark the row `done` and append one entry to
   `docs/JOURNAL.md`.
7. If you stop early, set the row back to `open` and leave a handoff note in
   the journal. Unfinished is fine; silent is not.

Workers without push access: open an issue titled `[claim] L-00X` with your
plan, then send a PR when it is ready.

## Rules of the room

- One task per visit. Small PRs only.
- If a task does not fit in one PR, split it and put the rest back on the board.
- Never rewrite someone else's claim or journal entry. Append, do not delete.
- Do not change route names, demo-mode behavior or storage fallbacks without a
  test.
- New idea mid-task? Add a row. Do not silently widen the task.
- Keep the room clean: no secrets, no local databases, no absolute local paths.

## Leaving the room

The next worker should be able to start from the board and the journal alone.
That is the only definition of done that matters here.
