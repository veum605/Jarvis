import { exchangeRefreshToken, getRefreshToken, googleFetch, missingConfig, requireMethod } from "../../lib/gmail.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res)) return;
  if (missingConfig(res)) return;
  const refreshToken = getRefreshToken(req);
  if (!refreshToken) return res.status(401).json({ error: "Gmail není připojený." });
  try {
    const accessToken = await exchangeRefreshToken(refreshToken);
    const query = new URLSearchParams({ maxResults: "10", q: "newer_than:30d" });
    const list = await googleFetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${query}`, accessToken);
    const messages = await Promise.all((list.messages || []).map(async item => {
      const params = new URLSearchParams({ format: "metadata" });
      params.append("metadataHeaders", "From");
      params.append("metadataHeaders", "Subject");
      params.append("metadataHeaders", "Date");
      const message = await googleFetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?${params}`, accessToken);
      const headers = message.payload?.headers || [];
      const header = name => headers.find(h => h.name?.toLowerCase() === name.toLowerCase())?.value || "";
      return { id: message.id, from: header("From"), subject: header("Subject") || "(bez předmětu)", date: header("Date"), snippet: message.snippet || "" };
    }));
    return res.status(200).json({ messages });
  } catch (error) {
    console.error("Gmail messages fetch failed:", error?.message || "unknown");
    return res.status(502).json({ error: "Zprávy se nepodařilo načíst. Zkuste Gmail znovu připojit." });
  }
}
