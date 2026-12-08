import { clearStateCookie, getBaseUrl, missingConfig, readCookies, requireMethod, setTokenCookie } from "../../lib/gmail.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res)) return;
  if (missingConfig(res)) return;
  const { code, state, error } = req.query || {};
  const cookies = readCookies(req);
  const expectedState = cookies.jarvis_gmail_state;
  const headers = { "Set-Cookie": "jarvis_gmail_state=; Path=/api/gmail; HttpOnly; Secure; SameSite=Lax; Max-Age=0" };
  if (error) return res.redirect(302, "/?gmail=denied");
  if (!code || !state || !expectedState || state !== expectedState) {
    res.setHeader("Set-Cookie", headers["Set-Cookie"]);
    return res.redirect(302, "/?gmail=oauth_error");
  }

  try {
    const body = new URLSearchParams({
      code: String(code),
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: getBaseUrl(req),
      grant_type: "authorization_code"
    });
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });
    const data = await response.json();
    if (!response.ok || !data.refresh_token) {
      console.error("Gmail OAuth token exchange failed:", data.error || response.status);
      res.setHeader("Set-Cookie", headers["Set-Cookie"]);
      return res.redirect(302, "/?gmail=token_error");
    }
    res.setHeader("Set-Cookie", [
      headers["Set-Cookie"],
      (() => {
        const original = res.getHeader("Set-Cookie");
        return original;
      })()
    ].filter(Boolean));
    setTokenCookie(res, data.refresh_token);
    return res.redirect(302, "/?gmail=connected");
  } catch (err) {
    console.error("Gmail OAuth callback failed:", err?.message || "unknown");
    res.setHeader("Set-Cookie", headers["Set-Cookie"]);
    return res.redirect(302, "/?gmail=oauth_error");
  }
}
