/**
 * server.js — CaniLens backend: one Express process owning
 * STT + LLM interpretation + Telegram bot + pairing + login page.
 */

require("dotenv").config();
const express = require("express");
const path = require("path");
const { transcribe, transcribeWav } = require("./stt");
const { interpret, FALLBACK } = require("./interpret");
const { pushInterpretation, startPolling, handlePairConfirm, pendingCodes } = require("./telegram");
const { getChatIdByCode, isValidCode } = require("./pair");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.raw({ type: "application/octet-stream", limit: "25mb" }));
app.use(express.static(path.join(__dirname, "public")));
// Spec component list names GET /login; static serves login.html.
app.get("/login", (_req, res) => res.sendFile(path.join(__dirname, "public", "login.html")));

// Fallback card used whenever something upstream fails.
function fallbackCard() {
  return { ...FALLBACK, fallback: true };
}

// POST /api/interpret
// Body: raw PCM bytes (Content-Type: application/octet-stream), with query
// params: ?code=<pairCode>&state=<prev state>&action=<prev action>
// or multipart with an "audio" file (used by curl testing).
app.post("/api/interpret", async (req, res) => {
  const pairCode = (req.query.code || "").toUpperCase();
  const previous = req.query.state
    ? { state: req.query.state, action: req.query.action || "" }
    : null;

  try {
    // Raw PCM (from the glasses) or a pre-wrapped WAV (from curl testing),
    // both posted as application/octet-stream.
    if (!req.is("application/octet-stream")) {
      return res.status(400).json({ error: "send PCM or WAV as application/octet-stream" });
    }
    const audio = Buffer.isBuffer(req.body) ? req.body : null;
    if (!audio || audio.length < 44) {
      return res.status(400).json({ error: "empty audio body" });
    }

    let card;
    try {
      const isWav = audio.slice(0, 4).toString() === "RIFF";
      const description = isWav ? await transcribeWav(audio) : await transcribe(audio);      if (!description) {
        // Silent/empty input: same safe card as any upstream failure (spec.md > Important Failure Modes).
        console.log("[interpret] empty transcription");
        card = fallbackCard();
      } else {
        console.log(`[interpret] transcript: "${description}"`);
        card = (await interpret(description, previous)) || fallbackCard();
      }
    } catch (err) {
      console.error("[interpret] upstream failed:", err.message);
      card = fallbackCard();
    }

    // PRD: STT/LLM failure -> fallback card but NO Telegram push (prd.md > States and Boundaries).
    if (!card.fallback) {
      pushInterpretation(pairCode, card); // fire-and-forget
    }
    res.json(card);
  } catch (err) {
    console.error("[interpret] request error:", err.message);
    res.status(500).json(fallbackCard());
  }
});

// POST /api/pair  { code, chatId? }
// Login page posts {code}; telegram.js already staged code->chatId in pendingCodes.
app.post("/api/pair", (req, res) => {
  const code = (req.body.code || "").toUpperCase();
  if (!isValidCode(code)) return res.status(400).json({ error: "invalid code format" });

  const chatId = pendingCodes.get(code) ?? req.body.chatId ?? null;
  if (chatId == null) {
    return res.status(404).json({ error: "unknown code — get one from the bot with /start" });
  }
  // Single confirm path (telegram.js): save, clear pending, message the chat.
  handlePairConfirm(code, chatId).catch((err) =>
    console.error("[pair] bot confirmation failed:", err.message));
  res.json({ ok: true, code });
});

// GET /api/paired?code=... — helper for demos/checks
app.get("/api/paired", (req, res) => {
  const code = (req.query.code || "").toUpperCase();
  res.json({ code, chatId: getChatIdByCode(code) });
});

const PORT = process.env.PORT || 5175;
app.listen(PORT, () => {
  console.log(`[canilens-backend] listening on http://localhost:${PORT}`);
  startPolling();
});
