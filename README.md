# LeadFlow 360 AI

[![CI](https://github.com/Rudra-Attri-Pandey/leadflow-360-ai/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Rudra-Attri-Pandey/leadflow-360-ai/actions/workflows/ci.yml)

**Lead qualification and WhatsApp CRM platform with intent scoring, prospect prioritization, sales automation, and pipeline management.**

LeadFlow 360 AI is a CRM prototype that extracts prospect requirements, prioritizes leads and simplifies sales follow-up through structured scoring and WhatsApp-ready responses.

[![Live App](https://img.shields.io/badge/Try_Live_App-000000?style=for-the-badge&logo=vercel)](https://05leadflow360ai.vercel.app)
![License declared MIT](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)
[![Stars](https://img.shields.io/github/stars/Rudra-Attri-Pandey/leadflow-360-ai?style=social)](https://github.com/Rudra-Attri-Pandey/leadflow-360-ai/stargazers)

![LeadFlow 360 AI Logo](logo.jpg)

**[Launch the live demo](https://05leadflow360ai.vercel.app)** — use synthetic leads only.

## Overview

LeadFlow combines lead intake, qualification, scoring, sales pipeline management and response drafting in one interface.

The original product blueprint describes a 128-dimensional intent scoring engine and NVIDIA Nemotron integration. The current checked backend implements deterministic scoring based on budget, urgency and text length, with rule-based extraction and response templates. The score is a prioritization heuristic, not a calibrated conversion probability.

## Key features

- Multi-channel lead intake from web, WhatsApp and email inquiries.
- Structured extraction of budgets, urgency and contact details.
- Lead scoring and sales-qualified lead prioritization at scores of 80 or above.
- WhatsApp deep links and email response drafts.
- Sales transcript processing and CRM stage updates.
- Follow-up deadlines and overdue alerts.
- Dedicated pipeline, lead intake, scoring and customer profile views.
- Embedded relational storage with optional Supabase persistence.

## How it works

```mermaid
flowchart TD
    A[Inbound inquiry] --> B[Lead extraction]
    B --> C[Rule-based scoring]
    C --> D[CRM pipeline]
    D --> E[Response drafts and follow-up]
    D --> F[(SQLite WASM or Supabase)]
    G[Sales transcript] --> D
```

## Tech stack

| Technology | Role |
| --- | --- |
| Node.js and JavaScript | Application runtime and business logic |
| Express.js | REST API and static frontend |
| sql.js / SQLite WASM | Embedded relational database |
| Supabase / PostgREST | Optional durable storage |
| NVIDIA Nemotron | AI integration described in the original blueprint; not verified as active in the current backend |
| Vercel | Demo deployment |

## Getting started

### Prerequisites

Install Node.js, npm and Git.

```bash
git clone https://github.com/Rudra-Attri-Pandey/leadflow-360-ai.git
cd leadflow-360-ai
npm install
npm run dev
```

Open [http://localhost:3005](http://localhost:3005).

### Environment configuration

See `.env.example` for available variables. The server reads process environment variables; supply them through your shell or deployment configuration.

| Variable | Purpose |
| --- | --- |
| PORT | Server port; defaults to 3005 |
| CORS_ORIGINS | Allowed frontend origins |
| API_KEY | Optional API key; not a substitute for complete authentication |
| SUPABASE_URL | Optional Supabase project URL |
| SUPABASE_SERVICE_ROLE_KEY | Server-only Supabase credential |

Never commit credentials or expose service-role keys to clients.

### Storage and demo limitations

Local development uses sql.js when Supabase is not configured. Configure both Supabase variables for durable storage. Serverless temporary files are not durable across instances or restarts.

The demo is not intended for real customer data. Complete authentication, route-level authorization and data protection should be implemented and verified before production use.

## Testing

```bash
npm test
```

**Previously reported: 15/15 stress tests passing** — run with `npm test` (runs `node test_leadflow_no_mercy.js`).

- **Injection attacks**: XSS (`<script>alert('xss_attack')</script>`), SQLi (`'; DROP TABLE leads; ...`), and unicode/emoji payloads are stored safely via parameterized inserts; the table-survival check passes.
- **Budget regex**: `Rs 1,50,000` → ₹150000, `50k INR` → ₹50000, `$12,000 USD` → ₹12000, no-budget text → ₹50000 fallback.
- **Batch speed (last green run)**: 100 leads ingested in **510ms** (assert < 1000ms). The suite prints a cumulative DB count (**404** rows here) because `leadflow.db` persists across runs.
- **Mutation storm (last green run)**: 500 stage transitions in **1479ms** (assert < 1500ms) with deterministic final stage `Archived / Lost`. Honest note: timings vary by machine and DB size — earlier runs measured 157–510ms (batch) and 374–1479ms (mutations), so the mutation check runs close to its threshold on large DBs and can be flaky.
- **Transcript stages**: won → `Contract Signed`, negotiation → `Proposal & Negotiation`, lost → `Archived / Lost`.
- No tests skipped. Legacy `test_leadflow_extreme.js` (5 checks: score math, extraction, transcript, DB count) also passes but is not wired to `npm test`.

These are historical results from the repository documentation, not a fresh test run.

---

## Working on this repo (humans and agents)

This repo is a room: take one task from the board, finish it, and leave the
journal entry that helps the next worker.

- [`AGENTS.md`](AGENTS.md) - rules, layout and commands
- [`SKILL.md`](SKILL.md) - task-level API and usage guide
- [`ROOM.md`](ROOM.md) - current state, board and claim protocol
- [`docs/JOURNAL.md`](docs/JOURNAL.md) - append-only visit history

Verify a change with `node --test test/api.test.cjs` and `npm test`. Claude
Code and Gemini CLI/Antigravity load `CLAUDE.md` and `GEMINI.md`; other agents
can start from `llms.txt`.

---

## Contributing

1. Fork the repository and clone your fork.
2. Create a branch with `git checkout -b feature/your-improvement`.
3. Implement a focused change and add relevant tests.
4. Run `npm test`.
5. Commit and push your branch.
6. Open a pull request against `main`.

Keep changes maintainable, document behavior changes and never include real customer records or secrets.

[Report an issue](https://github.com/Rudra-Attri-Pandey/leadflow-360-ai/issues) · [Open a pull request](https://github.com/Rudra-Attri-Pandey/leadflow-360-ai/pulls)

## License

MIT is declared in package.json and the previous README. A standalone LICENSE file was not found on main.

## Author

**Rudra Attri Pandey | VoidReformer**

[Explore more projects](https://github.com/Rudra-Attri-Pandey)

If this project is useful, consider [starring the repository](https://github.com/Rudra-Attri-Pandey/leadflow-360-ai) or [trying the demo](https://05leadflow360ai.vercel.app).
