import { GoogleGenAI } from "@google/genai";

// Gemini Developer API (AI Studio API keys) supports the 2.5 Flash TTS model.
// Gemini 3.8 Flash TTS requires the separate Gemini Enterprise/Vertex AI
// authentication flow and cannot be called with a plain API key.
// Kore is a supported Gemini prebuilt voice commonly used for a feminine presentation.
const KLARA_VOICE = "Kore";
const DEFAULT_MODEL = "gemini-2.5-flash-preview-tts";
const SAMPLE_RATE = 24000;

function pcmToWav(pcm) {
  const header = Buffer.alloc(44);
  const dataLength = pcm.length;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataLength, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataLength, 40);
  return Buffer.concat([header, pcm]);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Použijte metodu POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "Chybí GEMINI_API_KEY ve Vercelu."
    });
  }

  const text = req.body?.text;
  if (typeof text !== "string" || !text.trim() || text.length > 5000) {
    return res.status(400).json({ error: "Text pro hlasový výstup je prázdný nebo příliš dlouhý." });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_TTS_MODEL || DEFAULT_MODEL,
      contents: [{
        role: "user",
        parts: [{
          text: `Přečti přesně následující text přirozeným, klidným a přátelským českým ženským hlasem. Neměň jeho obsah: ${text.trim()}`
        }]
      }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: KLARA_VOICE }
          },
          languageCode: "cs-CZ"
        }
      }
    });

    const audioPart = response.candidates?.[0]?.content?.parts
      ?.find((part) => part.inlineData?.data)?.inlineData;
    if (!audioPart?.data) {
      console.error("Gemini TTS returned no audio part.");
      return res.status(502).json({
        error: "Gemini nevrátil zvuková data. Zkontrolujte přístup ke Gemini TTS modelu."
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
    console.error("Gemini TTS request failed:", error?.status || error?.name || "unknown", error?.message || "");
    return res.status(502).json({
      error: "Gemini TTS požadavek selhal. Zkontrolujte, zda GEMINI_API_KEY patří ke Google AI Studio a zda má účet přístup k modelu."
    });
  }
}
