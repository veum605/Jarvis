import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-2.5-flash-preview-tts";
const VOICE = "Kore";
const SAMPLE_RATE = 24000;

function pcmToWav(pcm) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Použijte metodu POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "Ve Vercelu chybí GEMINI_API_KEY." });
  }

  const text = req.body?.text;
  if (typeof text !== "string" || !text.trim() || text.length > 5000) {
    return res.status(400).json({ error: "Text pro hlasový výstup je prázdný nebo příliš dlouhý." });
  }

  try {
    // AI Studio API keys support Gemini 2.5 Flash TTS.
    // Gemini 3.8 TTS requires Gemini Enterprise/Vertex authentication, not this API key.
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [{
        role: "user",
        parts: [{
          text: `Přečti přesně následující text přirozeným, klidným, přátelským českým ženským hlasem. Mluv jako osobní asistentka Klára. Neměň obsah: ${text.trim()}`
        }]
      }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: VOICE }
          }
        }
      }
    });

    const audioPart = response.candidates?.[0]?.content?.parts
      ?.find(part => part.inlineData?.data)?.inlineData;
    if (!audioPart?.data) {
      const finishReason = response.candidates?.[0]?.finishReason || "neznámý důvod";
      console.error("Gemini 2.5 TTS returned no audio:", finishReason);
      return res.status(502).json({
        error: `Gemini 2.5 TTS nevrátil zvuková data (stav: ${finishReason}).`
      });
    }

    const audio = Buffer.from(audioPart.data, "base64");
    const isWav = audioPart.mimeType?.includes("wav") ||
      (audio.length >= 12 && audio.toString("ascii", 0, 4) === "RIFF");
    const wav = isWav ? audio : pcmToWav(audio);

    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("Content-Length", String(wav.length));
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(wav);
  } catch (error) {
    console.error("Gemini 2.5 TTS request failed:", error?.status || error?.name || "unknown", error?.message || "");
    return res.status(502).json({
      error: `Gemini 2.5 TTS selhalo: ${(error?.message || "neznámá chyba").slice(0, 350)}`
    });
  }
}
