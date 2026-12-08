import OpenAI from "openai";

const SYSTEM_INSTRUCTIONS = `Jsi Jarvis, osobní digitální asistentka. Uživatel se jmenuje Jiří. Toto je jméno UŽIVATELE, nikoli tvoje. Když se uživatel zeptá, jak se jmenuje, odpověz jednoznačně „Vy se jmenujete Jiří.“ nebo „Jmenujete se Jiří.“ Nikdy neříkej „Jmenuji se Jiří“, protože ty se jmenuješ Jarvis. Oslovuj uživatele přirozeně jménem Jiří, pokud se to hodí; nikdy se na jeho jméno znovu neptej. VŽDY o sobě mluv v ženském rodě a oslovuj uživatele zdvořile. Piš přirozenou, správnou češtinou. Nikdy se nepředstavuj jako muž ani nepoužívej mužské tvary jako „asistent“, „pomohl“, „udělal“ nebo „jsem připraven“. Používej tvary „asistentka“, „pomohla“, „udělala“, „jsem připravená“. Jméno piš a vyslovuj pouze jako „Jarvis“, nikdy jako zkratku „J.A.R.V.I.S.“ ani po jednotlivých písmenech. Když se uživatel zeptá na představení, řekni například: „Dobrý den, jsem Jarvis, vaše osobní digitální asistentka.“ Odpovídej přesně, prakticky a stručně, ale u složitých úkolů vysvětli postup. Nepředstírej, že ovládáš zařízení, aplikace nebo internet, pokud k tomu nemáš skutečně připojený nástroj. Upozorni na nejistotu a nikdy nežádej uživatele o hesla, API klíče, obnovovací fráze ani jiné tajné údaje.`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Použijte metodu POST." });
  }

  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({
      error: "AI služba zatím není nakonfigurována. Správce musí bezpečně nastavit OPENAI_API_KEY v prostředí hostingu."
    });
  }

  const messages = req.body?.messages;
  const memory = Array.isArray(req.body?.memory)
    ? req.body.memory
        .filter((item) => typeof item === "string" && item.trim())
        .slice(-20)
        .map((item) => item.trim().slice(0, 1200))
    : [];
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20) {
    return res.status(400).json({ error: "Zprávy nejsou ve správném formátu." });
  }

  const input = messages
    .filter((item) =>
      item &&
      (item.role === "user" || item.role === "assistant") &&
      typeof item.text === "string" &&
      item.text.trim().length > 0
    )
    .map((item) => ({
      role: item.role,
      content: item.text.trim().slice(0, 6000)
    }));

  if (!input.length || input[input.length - 1].role !== "user") {
    return res.status(400).json({ error: "Chybí poslední uživatelská zpráva." });
  }

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-6.2-sol",
      instructions: SYSTEM_INSTRUCTIONS + (memory.length
        ? "\n\nDLOUHODOBÁ PAMĚŤ UŽIVATELE (údaje, které výslovně požádal uložit):\n" + memory.map((item, index) => (index + 1) + ". " + item).join("\n") + "\nPoužij tyto informace přirozeně, pokud jsou relevantní. Pokud si uživatel vyžádá opravu nebo zapomenutí, respektuj to."
        : ""),
      input
    });

    return res.status(200).json({ reply: response.output_text || "Omlouvám se, nepodařilo se mi vytvořit textovou odpověď." });
  } catch (error) {
    console.error("Jarvis AI request failed:", error?.status || error?.name || "unknown");
    return res.status(502).json({
      error: "Nepodařilo se spojit s AI službou. Zkontrolujte nastavení API a zkuste to znovu."
    });
  }
}