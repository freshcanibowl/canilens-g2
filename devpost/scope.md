---
doc: scope
status: approved
---

# CaniLens — G2 Glasses for Pet Owners

One line: a pair of Even Realities G2 glasses app that turns the owner's spoken description of their pet's behavior into an instant AI interpretation of what the pet is feeling and what to do — delivered as a one-glance message on the glasses, with a Telegram bot companion that pushes pet-care tips and knowledge.

## The Unique Kernel
An AI that translates everyday pet body language — described in the owner's own words, spoken mid-moment — into a plain, actionable one-line insight shown on the glasses within seconds. No sensor on the pet, no camera: the owner's eyes and voice are the sensors, the AI is the translator. That is what makes it different from generic pet apps or generic smart-glass assistants.

## Who It's For
A dog or cat owner who loves their pet but can't always read it — standing in the living room at 10pm thinking "why is my dog pacing and whining again?" They currently Google symptoms on their phone, which is slow, alarmist, and takes their eyes off the pet.

## The Core Loop
1. Owner notices the pet doing something and speaks to the glasses (mic → Whisper-style STT on our backend): "my dog is pacing and won't settle."
2. Backend sends the transcript to an LLM (OpenRouter) with a pet-context prompt; the response is distilled to a glanceable card: e.g. **"Anxious — try a short walk or a quiet spot."**
3. The card shows on the G2 display (576×288 monochrome green, a few words).
4. The Telegram bot simultaneously pushes the same tip plus a short knowledge card ("why dogs pace: …") and curated pet-care news/knowledge to the owner's Telegram.
5. Owner can reply by voice on the glasses or in Telegram ("what if that doesn't work?") and get the next line on the glasses.

## Inspiration & Identity
Calm and glanceable, like the "inbox in 30 seconds" pattern from the hackathon brief. One thing on screen, few words, monochrome green. The vibe is a quiet, knowledgeable friend whispering an interpretation — not a medical dashboard. No URLs volunteered yet.

## Why This Matters to the Learner
The learner owns/loves pets and wants to build for the G2 hardware on a real hackathon track (AI Assistants & Work), demonstrating a voice → AI → glanceable-display loop end to end within the hackathon's 2–4 hour PoC window.

## What "Working" Looks Like
A demo video (≤3 min, running in the Even Hub simulator): the owner speaks a behavior description, the glasses card updates within seconds with the interpretation and a suggested action, and the Telegram bot has sent the matching tip + knowledge card. Voice follow-up ("what if that doesn't work?") produces a second glanceable card. That's the "oh, that's cool" beat: describe → understand → act, hands-free, in under 10 seconds.

## The POC Boundary
In, tightly scoped:
- Even Hub web app (template) running in simulator: voice input via SDK mic audio, one glanceable card screen, voice follow-up.
- Node backend: STT endpoint, OpenRouter interpretation prompt (distilled one-liner), Telegram bot (companion tips + knowledge/news push), pairing-code sign-in (no Google OAuth in WebView).
- Telegram bot: sends tip + knowledge card, accepts replies.
- app.json whitelisting only our backend URLs; API keys server-side only.

## Later
- Persistent pet profile/memory (breed, age, history) for better interpretations.
- Multi-pet support.
- Vet-triage guidance ("should I book a checkup?") with safety framing.
- Morning Telegram briefing to the glasses (news digest loop).

## Explicitly Cut
- **Any sensor/camera/hardware on the pet** — G2 has no camera; hardware add-ons blow the PoC budget and the hackathon rules.
- **Google sign-in** — doesn't work in the WebView; pairing code instead.
- **Live streaming news feeds in the PoC** — Telegram pushes curated/static knowledge cards first; real feed wiring is Later.
- **On-glasses dashboards/history screens** — violates the one-glance design rule; not needed to prove the kernel.
