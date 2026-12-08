import { getRedirectUri, getSession } from "../../lib/gmail.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Použijte metodu GET." });
  const configuration = {
    clientIdConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
    clientSecretConfigured: Boolean(process.env.GOOGLE_CLIENT_SECRET),
    redirectUri: getRedirectUri()
  };
  try {
    const session = await getSession(req, res);
    return res.status(200).json({ connected: Boolean(session), email: session?.email || null, configuration });
  } catch {
    return res.status(200).json({ connected: false, email: null, reconnect: true, configuration });
  }
}
