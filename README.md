# CaniLens 🐕 Glasses

**Speak what your pet is doing — get an instant AI body-language read on your Even Realities G2 glasses, with tips mirrored to Telegram.**

Built for the Even Realities G2 hackathon (DoraHacks), track: **AI Assistants & Work**.

> You're standing in the living room at 10pm wondering why your dog is pacing and whining. Tap your glasses, say *"my dog is pacing and won't settle"* — within seconds the display shows **ANXIOUS — try a short walk**, and your Telegram receives the tip plus a short explainer of why dogs pace. Tap again to ask *"what if that doesn't work?"* and the card updates in place.

## How it works

```
G2 glasses (WebView app)          Backend (:5175, one Node process)
┌──────────────────────┐   PCM    ┌──────────────────────────────┐
│ tap → mic capture    │─────────→│ Whisper STT                  │
│ card: STATE + action │←─────────│ OpenRouter (strict JSON card)│
└──────────────────────┘   JSON   │ Telegram bot (long-polling)  │
                                  │ pairing codes + pairs.json   │
        Telegram chat ←───────────┘ tip + knowledge card on each read
```

- **Glasses app** (`glasses/`) — Vite + TypeScript web app using `@evenrealities/even_hub_sdk`. One glanceable card at a time on the 576×288 monochrome green display: idle prompt → listening → interpretation card → error/retry. Touchpad tap toggles capture; mic audio (PCM s16le 16 kHz mono) is batched per utterance and POSTed to the backend.
- **Backend** (`backend/`) — single Express server that owns all secrets: OpenAI Whisper for transcription, OpenRouter LLM that distills the description into `{state, action, tip, knowledge}` strict JSON (with a safe fallback card when anything fails), Telegram Bot API via long-polling (no webhook), and pairing codes stored in `data/pairs.json`.
- **Pairing** — no Google sign-in (it doesn't work in the WebView): the Telegram bot's `/start` gives a 6-character code; you enter it at the backend's login page. Interpretations then push to your chat.

## What existed before Nov 23 (hackathon rule)

Everything in this repo was written during the hackathon. Pre-existing components we *use* (but didn't write): the official Even Realities packages (`@evenrealities/even_hub_sdk`), the G2 hardware and Even Realities App, OpenAI Whisper API, OpenRouter-hosted LLMs, and the Telegram Bot API. Standard libraries: Express, Vite, dotenv.

## Setup

### Prerequisites
- Node.js 20+
- API keys: OpenAI (Whisper), OpenRouter (LLM), and a Telegram bot token from [@BotFather](https://t.me/BotFather)

### 1. Backend
```bash
cd backend
cp .env.example .env        # fill in OPENAI_API_KEY, OPENROUTER_API_KEY, TELEGRAM_BOT_TOKEN
npm install
npm start                   # → http://localhost:5175
```

### 2. Glasses app
```bash
cd glasses
npm install
npm run dev                 # → http://localhost:5173 (LAN-exposed)
```

### 3. Run in the Even Hub simulator
```bash
npx @evenrealities/evenhub-simulator --url http://localhost:5173
```
A browser window opens with the green glasses preview. Tap to talk, speak a pet description, and watch the card appear. To point the app at a LAN backend, open `http://<LAN-IP>:5173/?backend=http://<LAN-IP>:5175&code=YOURCODE`.

### 4. Test on real G2 glasses
```bash
npx @evenrealities/evenhub-cli qr --url http://<LAN-IP>:5173
```
Scan the QR with the Even Realities App (developer access enabled on the portal, glasses paired and updated). **Note:** update `glasses/app.json` → `permissions[network].whitelist` to include your current LAN IP before running on-device.

### Quick backend test without the glasses
```bash
curl -X POST "http://localhost:5175/api/interpret?code=YOURCODE" \
  -H "Content-Type: application/octet-stream" \
  --data-binary @some-16khz-mono.pcm
# → {"state":"ANXIOUS","action":"try a short walk","tip":"...","knowledge":"..."}
```
The pairing code comes from messaging your bot `/start`; without a code the interpretation still returns but Telegram push is skipped.

## Demo video script (≤ 3 min)

1. **0:00–0:20** — The problem: reading a pet's body language mid-moment. Show the idle glasses screen: *"Describe your pet… tap to talk"*.
2. **0:20–0:50** — Tap, speak: *"my dog is pacing and won't settle"*. Show the Listening → Thinking transition.
3. **0:50–1:20** — The card lands: **ANXIOUS / try a short walk**. Cut to Telegram: tip + knowledge card arrived.
4. **1:20–1:50** — Follow-up: tap again, *"what if that doesn't work?"* — card updates in place.
5. **1:50–2:20** — `/briefing` in Telegram: the curated daily pet-care briefing.
6. **2:20–2:50** — Architecture recap (diagram above) + the failure story: no camera on the glasses — the owner's eyes and voice are the sensors, the AI is the translator.

## Feature requests for the Even Hub team (submission section)

1. **Streaming STT support** — mic audio arrives as PCM chunks; a first-class `SttClient` with partial transcripts (like the `asr` template stub) would remove the manual WAV-wrapping/batching we do.
2. **Longer-lived event capture** — `isEventCapture` container behavior across rebuilds is subtle; a stable "global tap listener" API would simplify tap-to-talk toggling.
3. **Text auto-size helpers** — rendering glanceable multi-line cards requires manual `TextContainerProperty` sizing; a `Card(state, action, hint)` high-level component would help one-glance apps.
4. **Simulator mic simulation** — the simulator's synthetic audio makes end-to-end voice testing hard without a phone; a "replay WAV file as mic input" switch would make voice demos repeatable.
5. **Background push permission** — an app that isn't foreground can't surface anything; a lightweight "app card can receive one server push per N minutes" model would enable briefing-style apps without breaking the one-app-on-screen rule.

## Repo layout

```
glasses/   Even Hub web app (Vite + TS) — src/main.ts is the whole app
backend/   Express server — server.js, stt.js, interpret.js, telegram.js, pair.js
devpost/   Planning docs: scope.md, prd.md, spec.md, checklist.md
```

## Safety notes

- No user funds, no financial advice; pet insights are informational, never veterinary advice — the LLM prompt directs users to a vet for anything urgent.
- All API keys live server-side in `backend/.env` (gitignored). The glasses app talks only to the whitelisted backend.

## License

MIT
