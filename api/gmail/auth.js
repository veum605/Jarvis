import crypto from "node:crypto";
import { getRedirectUri, stateCookie } from "../../lib/gmail.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Použijte metodu GET." });
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(503).json({ error: "Chybí GOOGLE_CLIENT_ID nebo GOOGLE_CLIENT_SECRET ve Vercelu." });
  }
  const state = crypto.randomBytes(24).toString("base64url");
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: getRedirectUri(),
    response_type: "code",
    scope: "openid email https://www.googleapis.com/auth/gmail.readonly",
    access_type: "offline",
    prompt: "consent",
    state
  });
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Set-Cookie", stateCookie(state));
  return res.redirect(302, `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
