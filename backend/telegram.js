/**
 * telegram.js — Telegram Bot API via long-polling (getUpdates), no webhook.
 * Handles /start (pairing code), /briefing (curated lines), and free-text
 * chat replies. Sending is fire-and-forget: the glasses loop never waits
 * on or fails because of Telegram.
 */

const fs = require("fs");
const path = require("path");
const { chatReply } = require("./interpret");
const { getPairByCode, getChatIdByCode } = require("./pair");

const API = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;
const CODE_RE = /^[A-Z]{6}$/;

// pending pairing codes awaiting login-page confirmation: code -> chatId
const pendingCodes = new Map();

function generateCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

async function apiCall(method, payload) {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {}),
  });
  if (!res.ok) throw new Error(`Telegram ${method} ${res.status}`);
  return res.json();
}

async function sendMessage(chatId, text) {
  await apiCall("sendMessage", { chat_id: chatId, text });
}

// Called by server.js after a successful interpretation.
async function pushInterpretation(pairCode, card) {
  try {
    const chatId = getChatIdByCode(pairCode);
    if (!chatId) return; // unpaired: skip silently
    const msg = `🐾 ${card.state} — ${card.action}\n\n${card.tip}\n\n${card.knowledge}`;
    await sendMessage(chatId, msg);
  } catch (err) {
    console.error("[telegram] push failed:", err.message);
  }
}

async function handleUpdate(update) {
  const msg = update.message;
  if (!msg || !msg.text) return;
  const chatId = msg.chat.id;
  const text = msg.text.trim();

  if (text === "/start") {
    const code = generateCode();
    pendingCodes.set(code, chatId);
    await sendMessage(chatId,
      `Welcome to CaniLens! 🐕\nYour pairing code: ${code}\n\nEnter it on the CaniLens login page to link your glasses.`);
    return;
  }

  if (text === "/briefing") {
    const briefingPath = path.join(__dirname, "data", "briefing.json");
    try {
      const data = JSON.parse(fs.readFileSync(briefingPath, "utf8"));
      await sendMessage(chatId, `📰 CaniLens briefing\n\n${data.lines.join("\n\n")}`);
    } catch {
      await sendMessage(chatId, "Briefing unavailable right now.");
    }
    return;
  }

  // A code typed directly into the chat also pairs.
  if (CODE_RE.test(text.toUpperCase()) && pendingCodes.has(text.toUpperCase())) {
    const code = text.toUpperCase();
    await handlePairConfirm(code, chatId);
    return;
  }

  // Free text: LLM reply in the interpreter voice.
  try {
    const reply = await chatReply(text);
    await sendMessage(chatId, reply || "I couldn't come up with an answer — try rephrasing.");
  } catch (err) {
    console.error("[telegram] chat reply failed:", err.message);
    await sendMessage(chatId, "I'm having trouble thinking right now — try again in a moment.");
  }
}

async function handlePairConfirm(code, chatId) {
  const { savePair } = require("./pair");
  savePair(code, chatId);
  pendingCodes.delete(code);
  await sendMessage(chatId, `✅ Paired! Code ${code} is linked to this chat. Interpretations from your glasses will show up here.`);
}

function startPolling() {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    console.warn("[telegram] no TELEGRAM_BOT_TOKEN — poller disabled");
    return;
  }
  let offset = 0;
  const poll = async () => {
    try {
      const data = await apiCall("getUpdates", { offset, timeout: 25 });
      for (const update of data.result || []) {
        offset = update.update_id + 1;
        await handleUpdate(update).catch((err) =>
          console.error("[telegram] update error:", err.message));
      }
    } catch (err) {
      console.error("[telegram] poll error:", err.message);
    }
    setTimeout(poll, 1500);
  };
  poll();
  console.log("[telegram] long-polling started");
}

module.exports = { startPolling, pushInterpretation, sendMessage, pendingCodes, handlePairConfirm };
