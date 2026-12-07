import { GoogleGenAI } from "@google/genai";

const KLARA_VOICE = "Zephyr";
const DEFAULT_MODEL = "gemini-2.5-flash-preview-tts";

function pcmToWav(pcm, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const blockAlign = channels * bitsPerSample / 8;

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function toPlayableAudio(inlineData) {
  const audio = Buffer.from(inlineData.data, "base64");
  const mimeType = (inlineData.mimeType || "audio/pcm").toLowerCase();

  if (mimeType.includes("wav") || mimeType.includes("mpeg") || mimeType.includes("mp3") || mimeType.includes("ogg")) {
    return { audio, contentType: mimeType.split(";")[0] };
  }

  const rateMatch = mimeType.match(/rate=(\\d+)/);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  return { audio: pcmToWav(audio, sampleRate), contentType: "audio/wav" };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Použijte metodu POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "Hlas Kláry zatím není nakonfigurován. Ve Vercelu nastavte GEMINI_API_KEY."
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
          text: "Mluv česky jako Klára: přirozeným, příjemným, vřelým a klidným ženským hlasem. Zachovej přesné znění textu, nepřidávej komentář a čti plynule. Text k přečtení:\\n" + text.trim()
        }]
      }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: KLARA_VOICE }
          }
        }
      }
    });

    const parts = response.candidates?.[0]?.content?.parts || [];
    const audioPart = parts.find(part => part.inlineData?.data);
    if (!audioPart) {
      console.error("Gemini TTS returned no audio data.");
      return res.status(502).json({ error: "Hlas Kláry se nepodařilo vytvořit. Zkontrolujte model Gemini TTS." });
    }

    const { audio, contentType } = toPlayableAudio(audioPart.inlineData);
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Length", String(audio.length));
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(audio);
  } catch (error) {
    console.error("Gemini TTS request failed:", error?.status || error?.name || "unknown");
    return res.status(502).json({
      error: "Služba hlasu Kláry neodpověděla. Zkontrolujte GEMINI_API_KEY, dostupnost modelu a nastavení kvót."
    });
  }
}
