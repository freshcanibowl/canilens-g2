/**
 * pair.js — pairing codes <-> telegram chatId, stored in data/pairs.json.
 * One demo pairing is enough for the PoC; last pair wins.
 */

const fs = require("fs");
const path = require("path");

const PAIRS_PATH = path.join(__dirname, "data", "pairs.json");

function readPairs() {
  try {
    return JSON.parse(fs.readFileSync(PAIRS_PATH, "utf8"));
  } catch {
    return {};
  }
}

function writePairs(pairs) {
  fs.mkdirSync(path.dirname(PAIRS_PATH), { recursive: true });
  fs.writeFileSync(PAIRS_PATH, JSON.stringify(pairs, null, 2));
}

function savePair(code, chatId) {
  const pairs = readPairs();
  pairs[code] = chatId;
  writePairs(pairs);
}

function getChatIdByCode(code) {
  return readPairs()[code] || null;
}

function getPairByCode(code) {
  return { code, chatId: getChatIdByCode(code) };
}

function isValidCode(code) {
  return typeof code === "string" && /^[A-Z0-9]{6}$/.test(code);
}

module.exports = { savePair, getChatIdByCode, getPairByCode, isValidCode, readPairs };
