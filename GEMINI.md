# GEMINI.md

LeadFlow 360 AI is an Express app (MIT) for lead intake, rule-based scoring,
a five-stage CRM pipeline, response drafts and transcript-driven stage
updates. Storage is embedded sql.js or optional Supabase Postgres. There is
no LLM call in the current backend, and `API_KEY` is optional demo-mode
protection, not full authentication.

Project instructions, layout and commands:

@./AGENTS.md

When you need to use the app rather than change it, load the API quick
reference:

@./SKILL.md

Verify any change with `node --test test/api.test.cjs` and `npm test`. Both
suites set their own env and need no network.
