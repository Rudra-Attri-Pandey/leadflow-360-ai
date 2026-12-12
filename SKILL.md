# LeadFlow 360 AI — Skill: Lead Scoring & WhatsApp CRM Pipeline

## What this skill does
LeadFlow 360 AI is an enterprise-grade AI inbound lead qualification suite with 128-dimensional intent scoring, WhatsApp pipeline automation, and multi-channel lead ingestion (web forms, WhatsApp, email).

## Capabilities
- **128-dim intent scoring** — Parses requirements, extracts budget (₹), detects urgency, assigns 0–100 conversion probability
- **Multi-channel ingestion** — Web forms, WhatsApp messages, email inquiries
- **SQL qualification** — Leads scoring 80%+ auto-tagged as Sales Qualified Leads
- **WhatsApp & email responses** — 1-click personalized proposals, `wa.me` deep links
- **Call transcript processor** — Auto-updates deal stages from meeting transcripts
- **SLA violation alerts** — Tracks overdue follow-ups with alerts
- **15 stress tests** — SQL injection, XSS, batch speed, mutation storm all passing

## How to invoke
```bash
git clone https://github.com/Rudra-Attri-Pandey/leadflow-360-ai.git
cd leadflow-360-ai
npm install
npm start
# Open http://localhost:3005

# Live app: https://05leadflow360ai.vercel.app
npm test  # 15/15 stress tests passing
```

## Input/Output
- **Input:** Lead specs from web/WhatsApp/email, call transcripts
- **Output:** Qualified leads with intent scores, WhatsApp/email responses, deal stage updates

## Stack
- Express.js + sql.js (WASM SQLite) + in-memory fallback
- Deterministic rule-based scoring in `app.js` (no LLM call in the current backend)
- Supabase PostgREST (optional dual-mode)
- Glassmorphic multi-page UI

## License
MIT License 2026 — VoidReformer
