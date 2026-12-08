import { randomBytes } from "node:crypto";
import { getBaseUrl, missingConfig, requireMethod, setStateCookie } from "../../lib/gmail.js";

export default function handler(req, res) {
  if (!requireMethod(req, res)) return;
  if (missingConfig(res)) return;
  const state = randomBytes(24).toString("hex");
  setStateCookie(res, state);
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: getBaseUrl(req),
    response_type: "code",
    scope: "openid email https://www.googleapis.com/auth/gmail.readonly",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state
  });
  res.redirect(302, `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
