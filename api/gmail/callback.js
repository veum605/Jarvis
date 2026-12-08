import { allowedEmail, clearStateCookie, getRedirectUri, parseCookies, sealSession, sessionCookie } from "../../lib/gmail.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const cookies = parseCookies(req);
  const stateMatches = req.query?.state && cookies.jarvis_gmail_oauth_state === req.query.state;
  res.setHeader("Set-Cookie", [clearStateCookie()]);
  if (!stateMatches) return res.status(400).send("Přihlášení Google nebylo ověřeno (neplatný OAuth state). Vraťte se do Jarvise a zkuste připojení znovu.");
  if (req.query?.error) return res.status(400).send("Google přihlášení bylo zrušeno nebo zamítnuto: " + String(req.query.error));
  if (!req.query?.code) return res.status(400).send("Google nevrátil autorizační kód.");

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(req.query.code),
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        redirect_uri: getRedirectUri(),
        grant_type: "authorization_code"
      })
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok || !tokens.access_token || !tokens.id_token) {
      console.error("Google OAuth token exchange failed:", tokens.error || tokenResponse.status);
      return res.status(502).send("Google nepředal platné přihlašovací údaje. Zkontrolujte OAuth Client ID a Client Secret ve Vercelu.");
    }

    const verifyResponse = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(tokens.id_token));
    const identity = await verifyResponse.json();
    if (!verifyResponse.ok || identity.aud !== process.env.GOOGLE_CLIENT_ID || identity.email_verified !== "true") {
      return res.status(403).send("Google účet se nepodařilo bezpečně ověřit.");
    }
    if (String(identity.email || "").toLowerCase() !== allowedEmail()) {
      return res.status(403).send("Přihlaste se prosím účtem " + allowedEmail() + ". Jiný účet není pro tento Jarvis povolen.");
    }
    if (!tokens.refresh_token) {
      return res.status(502).send("Google neposlal obnovovací token. Vraťte se do Jarvise a zkuste připojení znovu.");
    }

    const session = {
      email: identity.email,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: Date.now() + (tokens.expires_in || 3600) * 1000
    };
    res.setHeader("Set-Cookie", [clearStateCookie(), sessionCookie(session)]);
    return res.redirect(302, "/?gmail=connected");
  } catch (error) {
    console.error("Gmail OAuth callback failed:", error?.message || "unknown");
    return res.status(500).send("Připojení Gmailu se nepodařilo dokončit. Zkuste to znovu.");
  }
}
