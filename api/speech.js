import { GoogleGenAI } from "@google/genai";

// Klára uses a prebuilt Gemini voice with a consistent Czech delivery style.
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

    // Gemini 3.8 Flash TTS supports GenerateContent, not the Interactions API.
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_TTS_MODEL || DEFAULT_MODEL,
      contents: [{
        role: "user",
        parts: [{
          text: text.trim(),
          speechMetadata: {
            style: "Warm, calm, friendly Czech female assistant voice. Natural conversational pace, clear Czech pronunciation, gentle intonation, confident and reassuring. Speak consistently in the same voice."
          }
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

    const audioData = response.candidates?.[0]?.content?.parts
      ?.find((part) => part.inlineData?.data)?.inlineData?.data;

    if (!audioData) {
      console.error("Gemini TTS returned no audio part.");
      return res.status(502).json({
        error: "Gemini nevrátil zvuková data. Zkontrolujte model a oprávnění API klíče."
      });
    }

    const audio = Buffer.from(audioData, "base64");
    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("Content-Length", String(audio.length));
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(audio);
  } catch (error) {
    console.error("Gemini TTS request failed:", error?.status || error?.name || "unknown");
    return res.status(502).json({
      error: "Gemini TTS selhalo. Zkontrolujte oprávnění klíče, dostupnost modelu a kvótu."
    });
  }
}
