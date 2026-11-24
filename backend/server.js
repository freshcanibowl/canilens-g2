/**
 * server.js — CaniLens backend: one Express process owning
 * STT + LLM interpretation + Telegram bot + pairing + login page.
 */

require("dotenv").config();
const express = require("express");
const path = require("path");
const { transcribe } = require("./stt");
const { interpret, FALLBACK } = require("./interpret");
const { pushInterpretation, startPolling, handlePairConfirm, pendingCodes } = require("./telegram");
const { savePair, getChatIdByCode, isValidCode } = require("./pair");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.raw({ type: "application/octet-stream", limit: "25mb" }));
app.use(express.static(path.join(__dirname, "public")));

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
    let pcm;
    if (req.is("application/octet-stream")) {
      pcm = req.body;
    } else if (req.is("multipart/form-data") && req.query.wav === "1") {
      // curl convenience: curl -F "audio=@test.wav" "...?wav=1" sends a WAV; skip stt wrap
      pcm = null;
    } else {
      return res.status(400).json({ error: "send PCM as application/octet-stream" });
    }

    let card;
    try {
      let description;
      if (pcm) {
        description = await transcribe(pcm);
      } else {
        // multipart WAV path: forward the raw WAV to Whisper directly
        description = await transcribeWavDirect(req);
      }
      if (!description) {
        return res.status(200).json({ error: "empty transcription" });
      }
      console.log(`[interpret] transcript: "${description}"`);
      card = (await interpret(description, previous)) || fallbackCard();
    } catch (err) {
      console.error("[interpret] upstream failed:", err.message);
      card = fallbackCard();
    }

    pushInterpretation(pairCode, card); // fire-and-forget
    res.json(card);
  } catch (err) {
    console.error("[interpret] request error:", err.message);
    res.status(500).json(fallbackCard());
  }
});

// Multipart WAV: extract the "audio" file and send to Whisper as-is.
async function transcribeWavDirect(req) {
  const form = new FormData();
  // express.raw doesn't parse multipart; use busboy-free approach via req body.
  // For curl testing simplicity we accept the WAV via octet-stream too, so this
  // branch handles a raw WAV buffer posted as octet-stream with ?wav=1.
  const wav = Buffer.isBuffer(req.body) ? req.body : null;
  if (!wav) throw new Error("no audio body");
  form.append("file", new Blob([wav], { type: "audio/wav" }), "audio.wav");
  form.append("model", "whisper-1");
  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: form,
  });
  if (!r.ok) throw new Error(`Whisper ${r.status}`);
  const data = await r.json();
  return (data.text || "").trim();
}

// POST /api/pair  { code, chatId? }
// Login page posts {code}; telegram.js already staged code->chatId in pendingCodes.
app.post("/api/pair", (req, res) => {
  const code = (req.body.code || "").toUpperCase();
  if (!isValidCode(code)) return res.status(400).json({ error: "invalid code format" });

  const chatId = pendingCodes.get(code) ?? req.body.chatId ?? null;
  if (chatId == null) {
    return res.status(404).json({ error: "unknown code — get one from the bot with /start" });
  }
  savePair(code, chatId);
  pendingCodes.delete(code);
  handlePairConfirm(code, chatId).catch(() => {}); // best-effort bot confirmation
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
