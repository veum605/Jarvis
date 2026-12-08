import { exchangeRefreshToken, getRefreshToken, googleFetch, missingConfig, requireMethod } from "../../lib/gmail.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res)) return;
  if (missingConfig(res)) return;
  const refreshToken = getRefreshToken(req);
  if (!refreshToken) return res.status(200).json({ connected: false });
  try {
    const accessToken = await exchangeRefreshToken(refreshToken);
    const profile = await googleFetch("https://www.googleapis.com/oauth2/v2/userinfo", accessToken);
    return res.status(200).json({ connected: true, email: profile.email || "" });
  } catch (error) {
    console.error("Gmail status check failed:", error?.message || "unknown");
    return res.status(200).json({ connected: false, error: "Připojení vyžaduje nové ověření." });
  }
}
