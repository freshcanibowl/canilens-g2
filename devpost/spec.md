---
doc: spec
status: approved
---

# CaniLens — Technical Spec

## How This Works, In Plain Language

There are three moving parts, each doing one job:

1. **The glasses app** — a small web page (Vite + TypeScript) that the Even Realities App loads into a WebView and shows on the G2's green display. It draws one card at a time using the official `@evenrealities/g1-ui` component kit. It knows two jobs: listen and show.
2. **The backend** — a single Node.js server that owns every secret and every external call. When the glasses send it recorded audio, it transcribes the speech, asks OpenRouter's LLM to distill it into a state word + action, sends the Telegram message, and returns the card to the glasses. All of that lives in one process.
3. **The Telegram bot** — not a separate service; it's part of the same backend process using **long-polling** (`getUpdates`), so no public URL or webhook is needed. It pushes the tip + knowledge card, answers chat replies, and hands out pairing codes.

Pairing is deliberately simple: the owner opens the Telegram bot, taps "Get code", and types the code into a plain browser login page. The backend stores code → telegram chat id in a small JSON file. No accounts, no passwords.

Why this shape: one backend process instead of three services, polling instead of webhooks, a JSON file instead of a database, and a handwritten card renderer instead of the full `g1-ui` kit on the glasses screen. Each cut keeps the demo loop intact: voice in → card out → Telegram out, in under 10 seconds.

## The Core Journey Through the System

1. **Pair once:** owner messages the bot → bot creates 6-char code → owner enters it at `http://localhost:5175` (login page served by the backend) → backend stores `{code: chatId}` in `data/pairs.json`.
   Implements `prd.md > Pairing and access`.
2. **Idle:** glasses app shows idle card `Describe your pet…` + `tap to talk` hint (an `addTextPage` with custom card).
   Implements `prd.md > Screens and Layout`.
3. **Listen:** owner taps the glasses touchpad → app receives a CLICK event (container with `isEventCapture: 1`) → shows `Listening…` card → calls `bridge.audioControl(true, AudioInputSource.Glasses)` → collects `audioEvent.audioPcm` chunks (PCM s16le, 16 kHz mono) → second tap ends capture and calls `audioControl(false)`.
   Implements `prd.md > Voice interpretation (the kernel)`.
4. **Interpret:** app POSTs the PCM to `POST /api/interpret` (multipart or raw octet-stream). Backend: Whisper STT → OpenRouter chat completion (strict JSON: `{state, action}`) → POSTs tip + knowledge card to the paired Telegram chat → returns `{state, action}` JSON to the glasses.
   Implements `prd.md > Voice interpretation`, `prd.md > Telegram companion bot`.
5. **Card:** glasses app renders the returned card: big state word, action line, hint line, via `addTextPage` card with `showInstant: true`.
   Implements `prd.md > Screens and Layout`.
6. **Follow up:** tap → listen → send again; app includes the previous `{state, action}` in the POST body so the LLM keeps context; card updates in place.
   Implements `prd.md > Voice interpretation (the kernel)`, follow-up criterion.

## Stack

| Piece | Choice | Why | Docs |
|---|---|---|---|
| Glasses app | Vite + TypeScript, `@evenrealities/even_hub_sdk` + `@evenrealities/g1-ui` | Official template shape; hackathon's required runtime | [hub.evenrealities.com/docs](https://hub.evenrealities.com/docs), [evenhub-templates](https://github.com/even-realities/evenhub-templates) |
| Backend | Node.js 20+, **Express 4**, no framework beyond that | One process owns STT + LLM + bot + login page; fewest moving parts | [expressjs.com](https://expressjs.com) |
| STT | **OpenAI Whisper API** (`audio/transcriptions`, model `whisper-1`) | One key, no local model install; PCM16kHz→WAV wrap in Node | [platform.openai.com/docs/guides/speech-to-text](https://platform.openai.com WAV/PCM: platform.openai.com/docs/guide/whisper/quickstart) |
| LLM | **OpenRouter** (`https://openrouter.ai/api/v1/chat/completions`, model `openrouter/auto` or `meta-llama/llama-3.1-8b-instruct:free` for zero-cost demo) | Scope decision; free tier works for a hackathon PoC | [openrouter.ai/docs](https://openrouter.ai/docs) |
| Telegram | Raw **Bot API long-polling** (`getUpdates`) via `fetch`, no bot framework | No webhook/public URL needed; no framework to learn | [core.telegram.org/bots/api](https://core.telegram.org/bots/api) |
| Pairing/login | Express serves a static `public/login.html` (plain HTML + fetch) | Google OAuth impossible in WebView; a form and a fetch call prove pairing | — |
| Storage | `data/pairs.json` (code → chatId), `data/briefing.json` (curated briefing lines) | PoC persistence without a database | — |

Keys needed (all server-side, in `.env`, never committed): `OPENAI_API_KEY` (Whisper), `OPENROUTER_API_KEY`, `TELEGRAM_BOT_TOKEN`. Verify exact model names/pricing early in the build — model slugs change.

## Where It Runs and How Someone Tries It

- **Glasses app:** `npm run dev` in `glasses/` → Vite on port 5173 (LAN-exposed via template plugin). Simulator: `npx @evenrealities/evenhub-simulator --url http://<LAN-IP>:5173` opens a browser preview of the green display. Real G2: `npx @evenrealities/evenhub-cli qr --url http://<LAN-IP>:5173` and scan with the Even Realities App (developer access enabled).
- **Backend:** `npm start` in `backend/` → Express on port 5175 serving `/api/*`, the login page, and polling Telegram.
- **Try it:** start backend → start glasses dev server → open simulator → tap → speak → card appears; Telegram chat receives the tip. For the demo video, record the simulator + the Telegram chat side by side.
- Submission needs: public GitHub repo + ≤3-min demo video. Deployment optional and not planned — local demo is sufficient.
- **Published repository: https://github.com/freshcanibowl/canilens-g2** (public, branch `main`, full planning docs included; audited for secrets before push — `.env`, `pairs.json`, logs and test artifacts are gitignored and never committed).
- Demo video: record the simulator + Telegram chat side by side per `README.md > Demo video script`; upload where reviewers can watch without authentication (YouTube unlisted or attached to the Devpost form).
- Node.js 20+ required; three API keys in `backend/.env`.

## Look and Feel

Carried from `prd.md > Look and Feel`. The glasses screen is monochrome green only: state word in large bold (fontSize 30, `g1-ui` `Text`), action line mid-size (fontSize 14–16), hint line small dim green (fontSize 8–10). No emojis or unicode (garbles on the display). No colors beyond green shades. The Telegram messages use short plain sentences, friendly interpreter tone, no alarmist language. Login page: black background, green text, single input + button — matching the glasses aesthetic.

## Components

### Glasses app (`glasses/`)
- **Startup page / idle card** — `createStartUpPageContainer` with idle card; dashboard click opens the app. PRD ref: Screens and Layout (idle).
- **Touch input handler** — CLICK event from the `isEventCapture: 1` container toggles listening; second tap ends. PRD ref: Voice interpretation.
- **Mic capture** — `audioControl(true, AudioInputSource.Glasses)`, accumulate `audioEvent.audioPcm` chunks, stop on second tap. PRD ref: Voice interpretation.
- **API client** — POST PCM + previous card to `/api/interpret`; handle non-200 → error card text. PRD ref: States and Boundaries.
- **Card renderer** — builds the `addTextPage` content for idle/listening/card/error states. PRD ref: Screens and Layout.

### Backend (`backend/`)
- **Express app** — routes: `POST /api/interpret`, `POST /api/pair`, `GET /login`, static `public/`. Implements PRD refs: Pairing and access, Voice interpretation.
- **STT adapter** — wraps PCM in a WAV header, POSTs multipart to OpenAI `audio/transcriptions`, returns transcript text. PRD ref: Voice interpretation.
- **Interpretation prompt** — OpenRouter chat completion, system prompt demanding strict JSON `{state: word, action: ≤6 words}`, previous context included when provided; on unparseable response returns fallback `{state:"UNSURE", action:"give your pet space and watch"}`. PRD ref: States and Boundaries.
- **Telegram sender** — `sendMessage` to paired chatId: tip line + knowledge card from the same LLM call (ask the model for a `tip` + `knowledge` fields too: `{state, action, tip, knowledge}`). PRD ref: Telegram companion bot.
- **Telegram poller** — loop `getUpdates` every ~1.5 s: `/start` → greeting + pairing code; `/briefing` → sends curated briefing lines from `data/briefing.json`; free text → LLM reply in interpreter voice. PRD ref: Telegram companion bot.
- **Pairing store** — read/write `data/pairs.json`. PRD ref: Pairing and access.

### Login page (`backend/public/login.html`)
- Form posts code → `POST /api/pair` → shows confirmation. PRD ref: Pairing and access.

## Data Model

- `data/pairs.json`: `{ "code": "AB12CD", "chatId": 123456789 }` — one demo pairing; written on pair, read on Telegram push.
- `data/briefing.json`: `{ "lines": ["...", "..."] }` — curated briefing text.
- **In the glasses app:** a small in-memory object `{ state, action, pcm: [] }` — previous card kept for follow-up context; nothing persists. Leave and come back: idle card again (in-memory state resets — consistent with PRD persistence: none).

## File Structure

```
CaniLensSpecs2026/
├── glasses/                    # Even Hub web app (Vite + TS)
│   ├── index.html
│   ├── app.json                # permissions: g2-microphone; network whitelist: http://<LAN-IP>:5175 + localhost
│   ├── vite.config.ts          # LAN IP plugin from template
│   └── src/
│       └── main.ts             # bridge setup, touch events, mic capture, API client, card renderer
├── backend/
│   ├── server.js               # Express: routes, static login, telegram poller start
│   ├── stt.js                  # PCM→WAV→Whisper
│   ├── interpret.js            # OpenRouter call + strict JSON parsing + fallback
│   ├── telegram.js             # sendMessage + getUpdates poller
│   ├── pair.js                 # pairing codes + pairs.json
│   ├── public/
│   │   └── login.html          # pairing code form
│   ├── data/
│   │   ├── pairs.json          # created on first pair (gitignored)
│   │   └── briefing.json       # curated briefing lines
│   └── .env                    # OPENAI_API_KEY, OPENROUTER_API_KEY, TELEGRAM_BOT_TOKEN (gitignored)
├── devpost/                    # planning docs (scope, prd, spec, checklist)
├── .gitignore
└── README.md                   # setup, preregistered "existed before Nov 23" note, demo script
```

## External Services and Dependencies

- **OpenAI Whisper API** — `POST https://api.openai.com/v1/audio/transcriptions` (multipart: `file` WAV 16kHz mono, `model: whisper-1`). Key: `OPENAI_API_KEY`. Cost: ~$0.006/min — trivial for demo. Docs: https://platform.openai.com/docs/guides/speech-to-text
- **OpenRouter** — `POST https://openrouter.ai/api/v1/chat/completions` (JSON: `model`, `messages`). Key: `OPENROUTER_API_KEY`. Use a free-tier model slug for the demo; verify current free slugs at build time. Docs: https://openrouter.ai/docs
- **Telegram Bot API** — `getUpdates` (long-poll), `sendMessage` (`chat_id`, `text`). Token via @BotFather. Free. Docs: https://core.telegram.org/bots/api
- **Even Realities SDK** — npm: `@evenrealities/even_hub_sdk`, `@evenrealities/g1-ui`; CLI/simulator: `@evenrealities/evenhub-cli`, `@evenrealities/evenhub-simulator`. Free. Docs: https://hub.evenrealities.com/docs

## Important Failure Modes

- **Whisper/OpenAI unreachable or 401** → backend returns `{state:"UNSURE", action:"give your pet space and watch"}` card text; glasses show it. Log server-side.
- **OpenRouter returns non-JSON/prose** → regex-extract first JSON object; else fallback card. Never crash the route.
- **No paired Telegram chat (or Telegram send fails)** → interpretation still returns to glasses; Telegram push skipped, server log notes it. Glasses loop is never blocked by Telegram.
- **Mic permission not granted / no audio chunks** → glasses show `Didn't catch that — try again` error card.
- **Simulator can't reach backend** (LAN IP vs localhost in `app.json` whitelist) → whitelist both `localhost:5175` and `http://<LAN-IP>:5175` — **the build must compute and write the LAN IP into app.json whitelist** (the template's vite plugin already knows the IP; reuse it).

## What Was Simplified and Why

- **JSON file** instead of a database — one demo pairing; full accounts/DB would add a service for nothing.
- **Long-polling bot** instead of webhook — no public URL, no tunneling for the demo.
- **Whisper API** instead of local Whisper — no model download; tradeoff: needs OpenAI key + network. The `evenhub-templates/asr` template's `SttClient` stub exists but a full WS streaming pipeline is over budget for the PoC; we batch PCM once per utterance.
- **Curated briefing** (`data/briefing.json`) instead of a live news pipeline — proves the Telegram channel without integration risk; live feeds are PRD-deferred.
- **One backend process** instead of separate services — fewest failure modes in 2–4 h.

## Decisions and Open Issues

- **Learner decisions carried forward:** owner-describes-AI-interprets kernel; OpenRouter single LLM; Telegram as companion+briefing; tap-to-talk; card = state+action+hint; pairing codes not OAuth.
- **Implementation details derived:** Express 4, JSON storage, long-polling, batched PCM per utterance, single `interpret` endpoint — agent recommendations sized to the PoC complexity budget.
- **Genuine uncertainty flagged:** exact current free-tier model slug on OpenRouter and the precise PCM framing the G2 mic emits in the simulator (16 kHz s16le mono per docs, but the simulator's synthetic audio path is unverified). **Build-time check:** log raw chunk bytes/length on first run, confirm Whisper returns sensible text with a wrapped WAV; if the simulator audio is synthetic/silent, demo with the phone mic (`AudioInputSource.Phone`) — behavior identical.
- **From PRD Open Questions — now resolved:** bot transport = **long-polling** (no public URL); STT = **OpenAI Whisper API** (batch per utterance).

## Notes on the hackathon's "existed before Nov 23" rule

Everything built during the hackathon window; the only pre-existing things are the official Even Realities packages/templates (say so in README), standard libraries, and the APIs themselves. No prior CaniLens code exists.
