# CLAUDE.md

LeadFlow 360 AI is an Express app (MIT) for lead intake, rule-based scoring,
a five-stage CRM pipeline, response drafts and transcript-driven stage
updates. Storage is embedded sql.js or optional Supabase Postgres. There is
no LLM call in the current backend, and `API_KEY` is optional demo-mode
protection, not full authentication.

Repo rules, layout and commands live in `AGENTS.md` and are imported below.
Task-level usage lives in `SKILL.md`.

@AGENTS.md

@SKILL.md

## Quick check before you finish

```bash
npm ci
node --test test/api.test.cjs
npm test
```
