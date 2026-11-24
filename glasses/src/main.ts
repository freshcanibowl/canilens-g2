/**
 * CaniLens glasses app — idle → listening → interpretation card → follow-up.
 *
 * Even Hub SDK surface (verified against @evenrealities/even_hub_sdk dist):
 * - EvenAppBridge.getInstance() / waitForEvenAppBridge()
 * - bridge.createStartUpPageContainer({textObject: [...]}) — required at startup
 * - bridge.rebuildPageContainer({textObject: [...]}) — redraw the page
 * - bridge.audioControl(true, AudioInputSource.Glasses) — mic on/off
 * - bridge.onEvenHubEvent: event.audioEvent.audioPcm chunks + event.textEvent.eventType (CLICK_EVENT = 0)
 *
 * The display is 576x288 monochrome green. No emojis/unicode. One glance per card.
 */
import {
  EvenAppBridge,
  waitForEvenAppBridge,
  AudioInputSource,
  OsEventTypeList,
  RebuildPageContainer,
  CreateStartUpPageContainer,
  TextContainerProperty,
  type EvenHubEvent,
} from "@evenrealities/even_hub_sdk";

// Backend origin: override with ?backend=http://host:5175 when testing over LAN.
const params = new URLSearchParams(location.search);
const BACKEND = params.get("backend") || "http://localhost:5175";
const PAIR_CODE = params.get("code") || "";

type Card = { state: string; action: string; tip?: string; knowledge?: string };
type Phase = "idle" | "listening" | "interpreting" | "card" | "error";

let phase: Phase = "idle";
let lastCard: Card | null = null;
let pcmChunks: Uint8Array[] = [];
let capturing = false;

// ---------- page rendering: one full-width text container per state ----------

const FULL = { xPosition: 10, yPosition: 40, width: 268, height: 64, isEventCapture: 1 };

function pageWith(content: string, brightness = 3): RebuildPageContainer {
  return new RebuildPageContainer({
    textObject: [
      new TextContainerProperty({
        ...FULL,
        containerID: 1,
        containerName: "canilens-card",
        content,
        textColor: brightness,
      }),
    ],
  });
}

async function showPage(content: string, brightness = 3) {
  try {
    const bridge = await waitForEvenAppBridge();
    await bridge.rebuildPageContainer(pageWith(content, brightness));
  } catch (err) {
    console.error("page update failed:", err);
  }
}

function renderIdle() {
  showPage("Describe your pet...\n\ntap to talk", 3);
}

function renderListening() {
  showPage("Listening...\n\ntap to stop", 4);
}

function renderInterpreting() {
  showPage("Thinking...\n\none moment", 3);
}

function renderCard(card: Card) {
  showPage(`${card.state}\n${card.action}\n\ntap to ask more`, 4);
}

function renderError(message: string) {
  showPage(`${message}\n\ntap to try again`, 2);
}

// ---------- mic capture + backend call ----------

async function startCapture() {
  pcmChunks = [];
  capturing = true;
  try {
    const bridge = await waitForEvenAppBridge();
    const ok = await bridge.audioControl(true, AudioInputSource.Glasses);
    if (!ok) throw new Error("host refused mic");
  } catch (err) {
    console.error("audioControl failed:", err);
    capturing = false;
    phase = "error";
    renderError("Mic unavailable");
  }
}

function stopCaptureAndInterpret() {
  capturing = false;
  EvenAppBridge.getInstance()
    .audioControl(false)
    .catch(() => {});
  phase = "interpreting";
  renderInterpreting();

  const total = pcmChunks.reduce((n, c) => n + c.length, 0);
  const pcm = new Uint8Array(total);
  let offset = 0;
  for (const c of pcmChunks) {
    pcm.set(c, offset);
    offset += c.length;
  }
  pcmChunks = [];

  if (total < 16000) {
    // Under ~0.5 s of 16 kHz audio: nothing usable.
    phase = "error";
    renderError("Didn't catch that");
    return;
  }

  const query = new URLSearchParams();
  if (PAIR_CODE) query.set("code", PAIR_CODE);
  if (lastCard) {
    query.set("state", lastCard.state);
    query.set("action", lastCard.action);
  }

  fetch(`${BACKEND}/api/interpret?${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: pcm,
  })
    .then((res) => res.json())
    .then((card: Card & { error?: string }) => {
      if (card.error) throw new Error(card.error);
      lastCard = card;
      phase = "card";
      renderCard(card);
    })
    .catch((err) => {
      console.error("interpret failed:", err);
      phase = "error";
      renderError("Didn't catch that");
    });
}

// ---------- events: mic chunks + tap handling ----------

function handleTap() {
  if (phase === "idle" || phase === "card" || phase === "error") {
    phase = "listening";
    renderListening();
    startCapture();
  } else if (phase === "listening") {
    stopCaptureAndInterpret();
  }
  // "interpreting": taps ignored until the card lands.
}

async function wireEvents() {
  const bridge = await waitForEvenAppBridge();
  bridge.onEvenHubEvent((event: EvenHubEvent) => {
    if (event.audioEvent?.audioPcm && capturing) {
      pcmChunks.push(event.audioEvent.audioPcm);
      return;
    }
    const eventType = event.textEvent?.eventType ?? event.listEvent?.eventType;
    if (eventType === OsEventTypeList.CLICK_EVENT) {
      handleTap();
    }
  });
}

// ---------- startup ----------

async function start() {
  try {
    const bridge = await waitForEvenAppBridge();
    const result = await bridge.createStartUpPageContainer(
      new CreateStartUpPageContainer(pageWith("CaniLens\n\ntap to start", 3))
    );
    console.log("startup container:", result);
    renderIdle();
    await wireEvents();
    console.log("CaniLens ready, backend:", BACKEND, "pairCode:", PAIR_CODE || "(none)");
  } catch (err) {
    console.error("startup failed:", err);
  }
}

start();
