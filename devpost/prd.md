---
doc: prd
status: approved
---

# CaniLens — Product Requirements

One line: CaniLens is a G2 glasses app for dog and cat owners that turns a spoken description of their pet's behavior into a one-glance AI interpretation on the glasses, mirrored by a Telegram bot companion that pushes tips, knowledge cards, and a daily briefing.
Source: `scope.md > One line`, `scope.md > The Unique Kernel`.

## The Core Journey

1. Owner pairs once: opens the Telegram bot, gets a pairing code, enters it on the companion login page (outside the WebView). Glasses app links to their chat.
2. Owner opens CaniLens on the G2. The screen shows an idle prompt: **"Describe your pet…"** with a small hint that tapping the glasses touch control starts listening.
3. Owner taps and speaks: *"my dog is pacing and won't settle."* A **"Listening…"** line replaces the idle prompt while audio streams to the backend STT.
4. Within seconds the display swaps to the interpretation card: state word, one action, a reply hint. The Telegram bot has already pushed the same tip plus a short knowledge card to the owner's chat.
5. Owner taps and speaks a follow-up (*"what if that doesn't work?"*) → the card updates in place with the next interpretation.
6. Success = the whole loop, voice in → card on glasses → Telegram message out, completes in under 10 seconds and is demonstrable in the simulator.
Source: `scope.md > The Core Loop`, `scope.md > What "Working" Looks Like`.

## Screens and Layout

Two surfaces, one screen each.

- **Glasses screen (576×288 monochrome green, one card at a time):**
  - Idle: `Describe your pet…` centered, small `tap to talk` hint at the bottom.
  - Listening: `Listening…` with a subtle pulse indicator.
  - Card: Line 1 emotion/state word in large text (e.g. `ANXIOUS`); Line 2 one suggested action (`Try a short walk`); Line 3 small hint (`tap to ask more`).
  - Error line: `Didn't catch that — try again` styled like a card with no state word.
- **Telegram bot chat:** on each interpretation it sends a message — tip line, a 2–3 sentence knowledge card ("why dogs pace…"), and responds to owner replies in chat. `/briefing` returns a short daily pet-care briefing (curated, a few lines).
Source: `scope.md > The Core Loop`; one-glance rule from the hackathon brief.

## Look and Feel

- Monochrome green on black — use the G2's native palette: bright green for the state word, dim green for hints; no other colors.
- Typography: large, bold, sans-serif for the state word; everything else small and quiet. Glanceable — total card ≤ ~12 words.
- Vibe: a calm, knowledgeable friend whispering one line — never a medical dashboard, never alarmist wording. Avoid em-dash clutter on the tiny screen.
Source: `scope.md > Inspiration & Identity`.

## Features and Behavior

### Voice interpretation (the kernel)
- Owner speaks a pet-behavior description; backend STT transcribes it; an LLM (OpenRouter, single model) interprets it into a state word + one suggested action, distilled for the display.
- Follow-up voice input updates the card in place, keeping the last interpretation as conversational context for the request.
- Source: `scope.md > The Unique Kernel`, `scope.md > The Core Loop`.
- As an owner who can't always read my pet, I want to speak what I see and get an instant interpretation so I can act without pulling out my phone.
  - [ ] Speaking a behavior description produces a card on the glasses within ~10 seconds.
  - [ ] Card shows exactly one state word, one action, one hint — nothing else.
  - [ ] A spoken follow-up produces an updated card that is consistent with the previous one.

### Telegram companion bot
- On each interpretation, the bot sends the tip plus a 2–3 sentence knowledge card explaining the behavior.
- The bot accepts chat replies and answers in the same friendly interpreter voice (routed through the same LLM).
- `/briefing` returns a short curated daily pet-care briefing.
- Source: `scope.md > The Core Loop`, step 4.
- As the same owner, I want the insight mirrored in Telegram with a bit of background so I can read more when my hands are free.
  - [ ] Every glasses interpretation produces a matching Telegram message with tip + knowledge card.
  - [ ] `/briefing` returns a multi-line briefing without error.
  - [ ] Replying in chat gets an LLM answer in the same voice.

### Pairing and access
- No Google sign-in (WebView limitation). Pairing code: owner opens the bot, gets a 6-character code, enters it on a plain browser login page; the glasses app then routes to the paired account.
- Source: `scope.md > The POC Boundary`.

## States and Boundaries

- **First use** — unpaired: login page asks for the pairing code from the bot; glasses app shows the idle prompt regardless (interpretation without pairing still works; Telegram push silently skipped).
- **Listening state** — mic streams only between tap-to-talk and end of utterance; not continuous.
- **STT failure / silence** — card shows `Didn't catch that — try again`; no Telegram push.
- **Unclear or unsafe AI answer** — LLM prompt constrains output to a state word + action; if the model returns nothing parseable, fall back to a generic calm card (` Unsure — give your pet space and watch`).
- **Telegram offline / send failure** — glasses loop unaffected; send failure logged, no user-facing error on the glasses.
- **Persistence** — none in the PoC. No history, no pet profile. Each session starts fresh; pairing link persists server-side for the demo account.
- **Boundary** — one app on screen at a time; no notifications from other apps; app does nothing when the user switches away. No financial, medical, or veterinary advice — knowledge cards are informational.

## Product Decisions

- **Owner describes, AI interprets** — chosen because G2 has no camera; keeps the PoC software-only and demo-friendly (scope decision).
- **Idle prompt, tap-to-talk** — assumed default (question unanswered); safer than always-listening and fits the glanceable interaction model.
- **Card = state word + action + hint** — assumed default (unanswered); maximizes glanceability while keeping the reply affordance visible.
- **Telegram: on-event push + `/briefing` only** — assumed default (unanswered); proves the companion channel without a live news pipeline.
- **Failure handling: STT retry hint + safe fallback card; Telegram failures silent** — assumed default (unanswered).
- **OpenRouter as the single LLM** — scope decision; one server-side key, simplest backend.

## What We're Building

1. Even Hub web app (official minimal template) in the simulator: idle screen, tap-to-talk mic capture, interpretation card rendering, in-place follow-up updates, error line.
2. Node backend: STT endpoint, OpenRouter interpretation prompt with strict card format, Telegram bot (webhook or polling) with tip + knowledge-card push, chat replies, `/briefing`, pairing-code generation and validation.
3. Plain login page (outside the WebView) for pairing-code entry.
4. `app.json` whitelisting only our backend URLs; all API keys server-side only.
5. README (setup, what existed before Nov 23) and a ≤3-minute simulator demo video script.

## Deferred From the POC

- **Pet profile / memory** — better interpretations later; adds storage and complexity not needed to prove the kernel.
- **Continuous news feed wiring** — `/briefing` uses curated content; live feeds are integration risk for the demo.
- **Multi-pet support** — one demo pet is enough for the loop.
- **Morning briefing scheduled push** — the demo uses `/briefing` on demand; scheduling infra is Later.

## Possible Later Enhancements

- Pet profile memory (breed, age, behavior history) for sharper interpretations.
- Vet-triage guidance with clear safety framing.
- Scheduled morning Telegram briefing delivered to the glasses.

## Non-Goals

- **Any sensor, camera, or hardware on the pet** — G2 has no camera; violates the PoC budget and the hackathon spirit.
- **Google sign-in / OAuth in the WebView** — known not to work; pairing code instead.
- **On-glasses dashboards, history, or settings screens** — violates the one-glance design rule.
- **Holding user funds / financial features** — hackathon money-safety rules.
- **Shipping API keys in the app** — all external calls route through the backend.

## Open Questions

- **Telegram bot transport (webhook vs. polling) and hosting for the demo** — does not block `4-spec` product-wise; decide technically in `4-spec` (can be a local-polling bot for the simulator demo).
- **STT provider choice** (OpenAI Whisper API vs. local Whisper) — product behavior identical; pick in `4-spec` based on cost/setup.
- Neither question is product-defining; both are flagged for the spec, not blocking PRD approval.
