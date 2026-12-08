import OpenAI from "openai";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Použijte metodu POST." });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "Ve Vercelu chybí OPENAI_API_KEY." });
  }

  const text = req.body?.text;
  if (typeof text !== "string" || !text.trim() || text.length > 1800) {
    return res.status(400).json({ error: "Text pro hlasový výstup je prázdný nebo delší než 1 800 znaků." });
  }

  try {
    const client = new OpenAI({ apiKey });
    const audio = await client.audio.speech.create({
      model: "gpt-4o-mini-tts",
      voice: "coral",
      input: text.trim(),
      instructions: "Speak Czech fluently and naturally. Use a warm, clear, friendly feminine voice, like a helpful personal assistant named Klára. Keep a conversational pace. Do not add or omit words.",
      response_format: "wav"
    });

    const wav = Buffer.from(await audio.arrayBuffer());
    if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 4) !== "WAVE") {
      console.error("OpenAI TTS returned an invalid WAV response.");
      return res.status(502).json({ error: "Hlasová služba nevrátila platný zvukový soubor." });
    }

    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("Content-Length", String(wav.length));
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(wav);
  } catch (error) {
    console.error("OpenAI TTS request failed:", error?.status || error?.name || "unknown", error?.message || "");
    return res.status(502).json({
      error: `OpenAI hlasový výstup selhal: ${(error?.message || "neznámá chyba").slice(0, 300)}`
    });
  }
}
