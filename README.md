# Dukaan Diary — Voice Bahi-Khata

A voice-powered digital accounting assistant for small Indian shopkeepers. Speak in Hindi, English or Hinglish to record sales, expenses, udhaar (credit) and payments.

## Run

```
npm install
npm run dev        # API on :3001 + web app on http://localhost:5173
```

Production: `npm run build && npm start` (serves the built app and API on `PORT`, default 3001).

Requires Node 22.13+ (uses the built-in `node:sqlite`; no native build step).

## Features
- **Voice entry**: big mic button (Web Speech API, `hi-IN` or `en-IN`). The extracted entries (type, amount, customer, details, date) are shown for confirmation and editing before saving. One sentence can hold several entries ("…aur…").
- **Demo mode**: tap any example sentence to simulate voice input, or type. Works with no API key.
- **AI mode**: set `ANTHROPIC_API_KEY` in `.env` (see `.env.example`) to use Claude (`claude-opus-5-5`, low effort, structured JSON output, with server-side refusal fallback enabled). If the AI call fails, the app falls back to the built-in parser.
- **Dashboard**: today's sales, expenses, pending udhaar, net earnings, 7-day chart, top dues, recent entries.
- **Udhaar ledger**: customers, search, balances, running-balance history, quick "Give udhaar" / "Receive payment", WhatsApp reminder.
- **History**: search, filter by type and date range, edit and delete.
- **Reports**: daily and weekly summaries with comparison to the previous period, cash in hand, biggest expenses, pending list, WhatsApp share and print.
- Hindi / English UI toggle. Sample data is seeded on first run (Reports → "Reset sample data").

## Layout
- `server/` — Express API, SQLite storage (`server/data/dukaan.db`), rule-based Hinglish parser (`parser.js`, tests in `parser.test.js`), Claude extraction (`ai.js`)
- `src/` — React + Tailwind v4 frontend

`npm test` runs the parser tests.
