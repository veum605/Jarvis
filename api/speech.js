const VOICE = "cs-CZ-VlastaNeural";

function escapeXml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Použijte metodu POST." });
  }

  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;

  if (!key || !region) {
    return res.status(503).json({
      error: "Český hlas ještě není nakonfigurován. Ve Vercelu je potřeba nastavit AZURE_SPEECH_KEY a AZURE_SPEECH_REGION."
    });
  }

  if (!/^[a-z0-9-]+$/i.test(region)) {
    return res.status(500).json({ error: "Oblast Azure Speech není nastavena správně." });
  }

  const text = req.body?.text;
  if (typeof text !== "string" || !text.trim() || text.length > 5000) {
    return res.status(400).json({ error: "Text pro hlasový výstup je prázdný nebo příliš dlouhý." });
  }

  const ssml = `<speak version="1.0" xml:lang="cs-CZ"><voice name="${VOICE}">${escapeXml(text.trim())}</voice></speak>`;

  try {
    const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "Jarvis-Web"
      },
      body: ssml
    });

    if (!response.ok) {
      console.error("Azure Speech request failed:", response.status);
      return res.status(502).json({
        error: "Azure Speech nedokázal vytvořit český hlas. Zkontrolujte klíč, oblast a stav služby."
      });
    }

    const audio = Buffer.from(await response.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", String(audio.length));
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(audio);
  } catch (error) {
    console.error("Azure Speech request error:", error?.name || "unknown");
    return res.status(502).json({ error: "Hlasovou službu se nepodařilo kontaktovat." });
  }
}
