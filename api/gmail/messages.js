import { getSession, gmailFetch } from "../../lib/gmail.js";

function header(headers, name) {
  return headers?.find((item) => item.name?.toLowerCase() === name.toLowerCase())?.value || "";
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Použijte metodu GET." });
  try {
    const session = await getSession(req, res);
    if (!session) return res.status(401).json({ error: "Gmail není připojen. Připojte nejprve svůj účet." });
    const list = await gmailFetch("messages?maxResults=8&labelIds=INBOX", session.access_token);
    const messages = await Promise.all((list.messages || []).map(async (item) => {
      const message = await gmailFetch("messages/" + encodeURIComponent(item.id) + "?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date", session.access_token);
      const headers = message.payload?.headers || [];
      return {
        id: message.id,
        from: header(headers, "From"),
        subject: header(headers, "Subject") || "(bez předmětu)",
        date: header(headers, "Date"),
        snippet: message.snippet || ""
      };
    }));
    return res.status(200).json({ messages });
  } catch (error) {
    console.error("Gmail messages failed:", error?.message || "unknown");
    return res.status(502).json({ error: "E-maily se nepodařilo načíst. " + (error?.message || "") });
  }
}
