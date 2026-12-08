const MODEL = "gemini-3.8-flash-tts";
const FALLBACK_VOICE = "Kore";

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
    // Ask Google's voice catalog for a Czech female-presenting voice first.
    // If the catalog has no match, use Kore as a stable prebuilt fallback.
    let voice = FALLBACK_VOICE;
    try {
      const params = new URLSearchParams({
        language_code: "cs-CZ",
        gender: "female",
        type: "prebuilt",
        page_size: "10"
      });
      const voiceResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/voices?${params}`, {
        headers: { "x-goog-api-key": apiKey }
      });
      if (voiceResponse.ok) {
        const voiceData = await voiceResponse.json();
        const match = voiceData.voices?.find(item => item.id || item.name);
        if (match) voice = match.id || match.name;
      }
    } catch (voiceLookupError) {
      console.warn("Czech female voice lookup failed; using fallback voice.");
    }

    // Use the current Gemini 3.8 TTS Interactions API on v1beta.
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        model: MODEL,
        input: [{
          type: "user_input",
          content: [{
            type: "text",
            text: text.trim(),
            annotations: [{
              type: "speech_metadata",
              style: "Speak naturally in Czech with a warm, calm, friendly feminine voice. Clear pronunciation and moderate pace."
            }]
          }]
        }],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [{ voice }]
        }
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = data?.error?.message || data?.message || "Google Gemini TTS požadavek selhal.";
      console.error("Gemini TTS API error:", response.status, message);
      return res.status(502).json({
        error: `Gemini TTS chyba (${response.status}): ${message.slice(0, 500)}`
      });
    }

    // The REST Interactions API returns audio in steps[].content[].data (base64).
    const steps = Array.isArray(data.steps) ? data.steps : [];
    let audioBase64 = null;
    for (const step of steps) {
      if (step.type !== "model_output" || !Array.isArray(step.content)) continue;
      for (const item of step.content) {
        if (item.type === "audio" && typeof item.data === "string") audioBase64 = item.data;
      }
    }

    if (!audioBase64 && typeof data.output_audio?.data === "string") {
      audioBase64 = data.output_audio.data;
    }
    if (!audioBase64) {
      console.error("Gemini TTS response contained no audio:", JSON.stringify(data).slice(0, 1200));
      return res.status(502).json({ error: "Gemini odpověděl, ale neposlal zvuková data." });
    }

    const audio = Buffer.from(audioBase64, "base64");
    if (audio.length < 44 || audio.toString("ascii", 0, 4) !== "RIFF") {
      console.error("Gemini TTS returned unexpected audio format.");
      return res.status(502).json({ error: "Gemini vrátil zvuk v neočekávaném formátu." });
    }

    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("Content-Length", String(audio.length));
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(audio);
  } catch (error) {
    console.error("Gemini TTS request failed:", error?.name || "Error", error?.message || "");
    return res.status(502).json({
      error: "Spojení s Gemini TTS selhalo. Zkontrolujte přístup API klíče a dostupnost modelu."
    });
  }
}
