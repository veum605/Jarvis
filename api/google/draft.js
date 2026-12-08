import { getGoogleAccess, googleFetch } from "../../lib/google.js";

function encodeBase64Url(value) {
  return Buffer.from(value, "utf8").toString("base64url");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Použijte metodu POST." });
  try {
    const { to, subject, body } = req.body || {};
    if (typeof to !== "string" || !to.includes("@") || to.length > 320 ||
        typeof subject !== "string" || subject.length > 998 ||
        typeof body !== "string" || !body.trim() || body.length > 20000) {
      return res.status(400).json({ error: "Zkontrolujte příjemce, předmět a text konceptu." });
    }
    const { token } = await getGoogleAccess(req, res);
    const safeTo = to.replace(/[\r\n]/g, "");
    const safeSubject = subject.replace(/[\r\n]/g, "");
    const mime = [
      "To: " + safeTo,
      "Subject: " + safeSubject,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      body
    ].join("\r\n");
    const draft = await googleFetch("https://gmail.googleapis.com/gmail/v1/users/me/drafts", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: { raw: encodeBase64Url(mime) } })
    });
    return res.status(200).json({ saved: true, draftId: draft.id, message: "Koncept byl uložen v Gmailu. Nebyl odeslán." });
  } catch (error) {
    return res.status(400).json({ error: error.message || "Koncept se nepodařilo uložit." });
  }
}
