import { GoogleGenAI } from "@google/genai";

// Klára uses Google's Zephyr prebuilt voice with a consistent Czech delivery style.
const KLARA_VOICE = process.env.KLARA_VOICE || "Zephyr";
const DEFAULT_MODEL = "gemini-3.8-flash-tts";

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
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta" }
    });

    const response = await ai.interactions.create({
      model: process.env.GEMINI_TTS_MODEL || DEFAULT_MODEL,
      input: [{
        type: "user_input",
        content: [{
          type: "text",
          text: text.trim(),
          annotations: [{
            type: "speech_metadata",
            style: "Warm, calm, friendly Czech female assistant voice. Natural conversational pace, clear Czech pronunciation, gentle intonation, confident and reassuring. Speak consistently in the same voice."
          }]
        }]
      }],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [{ voice: KLARA_VOICE }]
      }
    });

    const audioData = response.output_audio?.data;
    if (!audioData) {
      console.error("Gemini TTS returned no output_audio data.");
      return res.status(502).json({
        error: "Hlas Kláry se nepodařilo vytvořit. Zkontrolujte model Gemini TTS a jeho dostupnost."
      });
    }

    // Gemini 3.8 unary TTS returns a complete WAV file by default.
    const audio = Buffer.from(audioData, "base64");
    res.setHeader("Content-Type", "audio/wav");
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
