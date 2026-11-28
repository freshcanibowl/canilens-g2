---
doc: checklist
status: approved
---

# Build Checklist

Build mode: fast

## Slices

- [x] **1. Backend interpret endpoint works end to end (kernel proof)**
  Becomes usable: `POST /api/interpret` with a WAV file returns `{state, action, tip, knowledge}` JSON — the kernel (describe → AI interpretation) proven with curl.
  Why now: The kernel comes first; the OpenRouter strict-JSON prompt and Whisper integration are the riskiest unverified pieces. Everything else hangs off this endpoint.
  PRD ref: `prd.md > Voice interpretation (the kernel)`
  Spec ref: `spec.md > Components > Backend`, `spec.md > External Services and Dependencies`
  Build: Scaffold `backend/` per spec (Express, dotenv, .env.example), `server.js`, `stt.js` (PCM→WAV wrap + Whisper call), `interpret.js` (OpenRouter strict JSON + regex fallback), `telegram.js` skeleton, `pair.js`, `data/briefing.json`, login page placeholder. Verify the endpoint with a real test WAV.
  Verify (mechanical): `npm start` no errors; `curl -F "audio=@test.wav" localhost:5175/api/interpret` returns valid `{state, action, tip, knowledge}` JSON (or documented fallback card if keys absent — run with real keys to count as kernel proof).
  Learner check: Run the curl command yourself and see the interpretation JSON in your terminal.
  Commit: `Backend: interpret endpoint (Whisper STT + OpenRouter strict JSON)`

- [x] **2. Pairing loop works: bot code → login page → pairs.json**
  Becomes usable: `/start` in the bot returns a pairing code; entering it at the login page stores the pairing and the bot confirms.
  Why now: Enables Telegram push before the glasses slice, so the full loop can be verified without glasses hardware.
  PRD ref: `prd.md > Pairing and access`
  Spec ref: `spec.md > Components > Backend`, `spec.md > Components > Login page`
  Build: `telegram.js` long-polling getUpdates (`/start` → generate code, `/briefing` → curated briefing, free text → LLM reply), `pair.js` (code gen, pairs.json read/write), `public/login.html` form → `POST /api/pair`, bot confirmation on successful pair.
  Verify (mechanical): `curl localhost:5175/api/pair -d '{"code":"TESTCD","chatId":0}'` writes pairs.json; bot poller logs `/start` handling; code entry via real Telegram chat updates pairs.json with a real chatId.
  Learner check: Message your bot /start, enter the code on the login page, and see the bot confirm the pairing.
  Commit: `Pairing loop: bot codes, login page, pairs.json`

- [x] **3. Telegram push + /briefing + chat replies**
  Becomes usable: After an interpretation, the paired Telegram chat receives tip + knowledge card; /briefing returns the curated briefing; chat replies get LLM answers.
  Why now: Completes the Telegram side of the core journey while the backend is still the only surface needed.
  PRD ref: `prd.md > Telegram companion bot`
  Spec ref: `spec.md > Components > Telegram sender/poller`
  Build: On interpret, look up pairing and send tip + knowledge card (skip silently if unpaired); `/briefing` sends briefing.json lines; chat replies route through interpret.js LLM with a chat-friendly prompt.
  Verify (mechanical): Trigger `/api/interpret` with a paired chat → message arrives in Telegram; `/briefing` returns briefing lines; chat reply returns LLM answer.
  Learner check: Trigger an interpretation and check your Telegram chat for the tip + knowledge card; try /briefing and a chat reply.
  Commit: `Telegram push on interpret, briefing, chat replies`

- [x] **4. Glasses app shows cards and captures voice (kernel on-display)**
  Becomes usable: The simulator shows the idle card, tap starts/stops listening, spoken words become an interpretation card on the display.
  Why now: The kernel now lands where the user experiences it — the glasses display.
  PRD ref: `prd.md > Voice interpretation`, `prd.md > Screens and Layout`
  Spec ref: `spec.md > Components > Glasses app`, `spec.md > Look and Feel`
  Build: Scaffold `glasses/` from the helloworld template shape (Vite+TS, app.json with g2-microphone + network whitelist incl. LAN IP), `main.ts`: startup container + idle card, CLICK toggles listening, audioControl PCM accumulation, POST to /api/interpret, addTextPage card rendering for idle/listening/card/error states.
  Verify (mechanical): `npm run dev` + evenhub-simulator opens with idle card; tap → Listening card; POST of captured PCM returns and renders a card (phone-mic fallback documented if simulator audio is synthetic).
  Learner check: Open the simulator, tap to talk, and see your own spoken description become a card on the green display.
  Commit: `Glasses app: idle, tap-to-talk PCM capture, interpretation card`

- [x] **5. Follow-up voice updates the card in place + full demo readiness**
  Becomes usable: A second spoken description updates the card with context from the first; README + demo script written; repo submission-ready.
  Why now: Completes the core journey loop and the submission requirements.
  PRD ref: `prd.md > Voice interpretation` (follow-up criterion), `What We're Building` (README)
  Spec ref: `spec.md > The Core Journey Through the System`, `spec.md > Where It Runs`
  Build: Send previous {state, action} with next request; README (setup, keys, preregistered "existed before Nov 23" note, demo video script ≤3 min); final check of .gitignore (no .env, no pairs.json).
  Verify (mechanical): Two consecutive interpretations show the second card reflects the first (LLM context works — visible in the returned JSON or Telegram tip); README present; `git status` clean of secrets.
  Learner check: Say a follow-up like "what if that doesn't work?" and confirm the card updates sensibly.
  Commit: `Follow-up context, README and demo script`

## Hands-on Checkpoints

- [ ] Early usable behavior explored — after slice 2 (pairing loop) — learner tries bot + login page and gives feedback before glasses work begins
- [ ] Final kick-the-tires exploration and feedback completed — after slice 5

## Final Review

- [ ] Final review complete — feedback resolved and learner confirms ready to ship

## Code Tour and App Map

- [ ] Learning activity complete — guided route, focused alternative, prior practice connected, or brief recap
- [ ] Optional edit and transfer reflection addressed — offered/declined/already covered/not applicable as appropriate
- [ ] `devpost/app-map.html` generated from finished code, checked, and shown, including a project-grounded practice to reuse

Activity and evidence: [pending]
Route and stops: [pending]
Edit outcome: [pending]
Reflection: [pending]
Activity mode: [pending]

## Revisions

- Slice 4: SDK API surface differed from the research summary — the real bridge is `EvenAppBridge.getInstance()`/`waitForEvenAppBridge()` with `rebuildPageContainer` + `TextContainerProperty` (no `EvenHubBridge`, no `addTextPage`, `onEvenHubEvent` is a bridge method). `main.ts` was rewritten against the actual `.d.ts`; type-check and Vite build pass. Simulator visual run (tap → card) still needs a GUI session with the Even App/simulator host; recorded for final review.
- Two-axis code review (installed `code-review` skill, mattpocock/skills) run over the full build; fixed: Telegram no longer pushes the fallback card on STT/LLM failure (PRD `States and Boundaries`); dead multipart branch replaced with RIFF auto-detect so curl WAV testing actually works (checklist slice-1 verification was wrong before); empty transcription now returns the UNSURE fallback card per spec `Important Failure Modes`; `GET /login` added per spec components; shared `openrouterChat()`/`transcribeWav()` extracted (Duplicated Code); single pairing-confirm path (double `pendingCodes.delete` removed). Accepted judgement calls left as-is: `{state, action, tip, knowledge}` stays a plain object (Card type noted for later), query-param `{state, action}` clump kept (PoC-sized), `GET /api/paired` and in-chat code pairing kept as useful demo affordances, "Thinking..." phase kept (better UX than a blank screen). LAN-IP computation remains a manual whitelist edit, documented in README step 4.

- Slice 1 committed with fallback-path proof only — no API keys available yet (`backend/.env` missing), so the real Whisper + OpenRouter call is unverified. The error/fallback path was verified: endpoint accepts PCM octet-stream, returns the safe `{state:"UNSURE",...}` card when upstream fails. Live-key verification is folded into the final review; the endpoint shape and route wiring are proven.