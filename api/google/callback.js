import crypto from "node:crypto";
import {
  allowedEmail, clearOAuthCookies, googleOAuthConfig, newOAuthState,
  readOAuthCookies, redirect, safeEqual, saveGoogleSession
} from "../../lib/google.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).send("Použijte metodu GET.");
  const base = process.env.APP_URL || "https://jarvis-jet-alpha.vercel.app";
  try {
    const { state: storedState, verifier } = readOAuthCookies(req);
    if (!safeEqual(req.query?.state, storedState) || !verifier) {
      clearOAuthCookies(res);
      return redirect(res, base + "/?google=error");
    }
    if (req.query?.error || !req.query?.code) {
      clearOAuthCookies(res);
      return redirect(res, base + "/?google=cancelled");
    }

    const { clientId, clientSecret, redirectUri } = googleOAuthConfig();
    const body = new URLSearchParams({
      code: String(req.query.code),
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier
    });
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok || !tokens.access_token) throw new Error("Google nepředal přístupový token.");

    const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: "Bearer " + tokens.access_token }
    });
    const profile = await profileResponse.json();
    if (!profileResponse.ok || !profile.email || profile.email.toLowerCase() !== allowedEmail()) {
      clearOAuthCookies(res);
      return redirect(res, base + "/?google=wrong-account");
    }

    saveGoogleSession(res, {
      email: profile.email.toLowerCase(),
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token || null,
      expires_at: Date.now() + (tokens.expires_in || 3600) * 1000
    });
    clearOAuthCookies(res);
    return redirect(res, base + "/?google=connected");
  } catch (error) {
    console.error("Google OAuth callback failed:", error?.message || "unknown");
    clearOAuthCookies(res);
    return redirect(res, base + "/?google=error");
  }
}
