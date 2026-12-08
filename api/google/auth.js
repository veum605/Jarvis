import crypto from "node:crypto";
import { googleOAuthConfig, newOAuthState, redirect } from "../../lib/google.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Použijte metodu GET." });
  try {
    const { clientId, redirectUri } = googleOAuthConfig();
    const state = crypto.randomBytes(24).toString("base64url");
    const verifier = crypto.randomBytes(48).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    newOAuthState(res, state, verifier);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose",
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256"
    });
    return redirect(res, "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString());
  } catch (error) {
    return res.status(500).json({ error: error.message || "Google OAuth není nakonfigurován." });
  }
}
