import { getSession, gmailFetch } from "../../lib/gmail.js";

function header(headers, name) {
  return headers?.find((item) => item.name?.toLowerCase() === name.toLowerCase())?.value || "";
}

function decodeBody(data) {
  if (!data) return "";
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

function collectBodies(part, output) {
  if (!part) return;
  const mimeType = (part.mimeType || "").toLowerCase();
  if (mimeType === "text/plain" && part.body?.data) output.plain.push(decodeBody(part.body.data));
  if (mimeType === "text/html" && part.body?.data) output.html.push(decodeBody(part.body.data));
  for (const child of part.parts || []) collectBodies(child, output);
}

function htmlToText(value) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n/g, "\n\n")
    .trim();
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Použijte metodu GET." });
  const id = typeof req.query?.id === "string" ? req.query.id : "";
  if (!id || id.length > 256) return res.status(400).json({ error: "Chybí platné ID e-mailu." });

  try {
    const session = await getSession(req, res);
    if (!session) return res.status(401).json({ error: "Gmail není připojen. Připojte nejprve svůj účet." });
    const message = await gmailFetch("messages/" + encodeURIComponent(id) + "?format=full", session.access_token);
    const headers = message.payload?.headers || [];
    const bodies = { plain: [], html: [] };
    collectBodies(message.payload, bodies);
    const body = (bodies.plain.join("\n\n").trim() || htmlToText(bodies.html.join("\n")) || message.snippet || "").slice(0, 30000);

    return res.status(200).json({
      message: {
        id: message.id,
        from: header(headers, "From"),
        subject: header(headers, "Subject") || "(bez předmětu)",
        date: header(headers, "Date"),
        body
      }
    });
  } catch (error) {
    console.error("Gmail message detail failed:", error?.message || "unknown");
    return res.status(502).json({ error: "Celý e-mail se nepodařilo načíst. " + (error?.message || "") });
  }
}
