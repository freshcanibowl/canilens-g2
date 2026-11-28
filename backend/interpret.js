/**
 * interpret.js — OpenRouter chat completion that distills a pet-behavior
 * description into strict JSON: {state, action, tip, knowledge}.
 * Falls back to a safe card when the model output can't be parsed.
 */

const FALLBACK = {
  state: "UNSURE",
  action: "give your pet space and watch",
  tip: "Hard to read this one. Keep things calm and watch for a minute.",
  knowledge: "When a pet's signals are mixed, the safest move is to reduce stimulation and observe before acting.",
};

const SYSTEM_PROMPT = `You are CaniLens, a calm pet body-language interpreter for dog and cat owners.
The owner describes what their pet is doing. You reply with ONLY a JSON object, no prose, no markdown fences:
{"state": "<ONE word emotion/state in CAPS, e.g. ANXIOUS, HAPPY, PAIN, BORED>",
 "action": "<one suggested action, max 6 words>",
 "tip": "<one short friendly sentence for Telegram>",
 "knowledge": "<2-3 sentences explaining why pets do this, plain language, not medical advice>"}
Rules: never give medical or veterinary advice; if signals seem dangerous, suggest contacting a vet;
if the description is unclear, use state "UNSURE".`;

function extractJson(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

function sanitize(obj) {
  if (!obj || typeof obj.state !== "string" || typeof obj.action !== "string") return null;
  return {
    state: obj.state.toUpperCase().slice(0, 20),
    action: obj.action.slice(0, 60),
    tip: (obj.tip || FALLBACK.tip).slice(0, 200),
    knowledge: (obj.knowledge || FALLBACK.knowledge).slice(0, 500),
  };
}

// One shared OpenRouter call for both interpretation and chat replies.
async function openrouterChat(messages, { temperature = 0.4, maxTokens = 300 } = {}) {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || "meta-llama/llama-3.1-8b-instruct:free",
      messages,
      temperature,
      max_tokens: maxTokens,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`OpenRouter ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "";
}

async function interpret(description, previous) {
  const userContent = previous && previous.state
    ? `Previous interpretation: ${JSON.stringify({ state: previous.state, action: previous.action })}\nOwner follow-up: ${description}`
    : description;

  const text = await openrouterChat(
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ],
    { temperature: 0.4, maxTokens: 300 }
  );
  return sanitize(extractJson(text));
}

async function chatReply(text) {
  const reply = await openrouterChat(
    [
      { role: "system", content: "You are CaniLens, a friendly pet body-language interpreter on Telegram. Answer briefly (2-4 sentences), plain language, no medical or veterinary advice; recommend a vet when something sounds urgent." },
      { role: "user", content: text },
    ],
    { temperature: 0.5, maxTokens: 200 }
  );
  return reply.trim() || null;
}

module.exports = { interpret, chatReply, FALLBACK };
