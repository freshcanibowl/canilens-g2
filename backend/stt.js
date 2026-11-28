/**
 * stt.js — PCM -> WAV -> OpenAI Whisper transcription.
 * The G2 mic emits PCM s16le, 16 kHz, mono (per Even Hub docs), sent as raw
 * bytes in the request body. We wrap it in a minimal WAV header and POST
 * multipart to the transcriptions endpoint.
 */

const PCM_RATE = 16000;
const PCM_CHANNELS = 1;

function pcmToWav(pcmBuffer) {
  const header = Buffer.alloc(44);
  const byteRate = PCM_RATE * PCM_CHANNELS * 2;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);          // fmt chunk size
  header.writeUInt16LE(1, 20);           // PCM
  header.writeUInt16LE(PCM_CHANNELS, 22);
  header.writeUInt32LE(PCM_RATE, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32);           // block align
  header.writeUInt16LE(16, 34);          // bits per sample
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function transcribe(pcmBuffer) {
  return transcribeWav(pcmToWav(pcmBuffer));
}

// Shared Whisper call: accepts any WAV buffer (raw PCM gets wrapped by transcribe()).
async function transcribeWav(wav) {
  const form = new FormData();
  form.append("file", new Blob([wav], { type: "audio/wav" }), "audio.wav");
  form.append("model", "whisper-1");

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: form,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Whisper ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  return (data.text || "").trim();
}

module.exports = { transcribe, transcribeWav, pcmToWav };
