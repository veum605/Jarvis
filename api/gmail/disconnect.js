import { clearSessionCookie } from "../../lib/gmail.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Použijte metodu POST." });
  res.setHeader("Set-Cookie", clearSessionCookie());
  return res.status(200).json({ connected: false });
}
