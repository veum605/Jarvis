import { getGoogleAccess, googleFetch } from "../../lib/google.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Použijte metodu GET." });
  try {
    const { token } = await getGoogleAccess(req, res);
    const query = new URLSearchParams({ maxResults: "15", labelIds: "INBOX" });
    const list = await googleFetch("https://gmail.googleapis.com/gmail/v1/users/me/messages?" + query, token);
    const messages = await Promise.all((list.messages || []).map(async (item) => {
      const fields = new URLSearchParams({ format: "metadata", metadataHeaders: "From", metadataHeaders: "Subject", metadataHeaders: "Date" });
      const message = await googleFetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/" + encodeURIComponent(item.id) + "?" + fields, token);
      const headers = Object.fromEntries((message.payload?.headers || []).map((header) => [header.name.toLowerCase(), header.value]));
      return {
        id: message.id,
        threadId: message.threadId,
        from: headers.from || "Neznámý odesílatel",
        subject: headers.subject || "(bez předmětu)",
        date: headers.date || "",
        snippet: message.snippet || "",
        unread: (message.labelIds || []).includes("UNREAD")
      };
    }));
    return res.status(200).json({ email: (await import("../../lib/google.js")).allowedEmail(), messages });
  } catch (error) {
    return res.status(401).json({ error: error.message || "E-maily se nepodařilo načíst." });
  }
}
