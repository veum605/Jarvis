import { allowedEmail, getGoogleSession } from "../../lib/google.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Použijte metodu GET." });
  const session = await getGoogleSession(req);
  return res.status(200).json({ connected: Boolean(session), email: session?.email || allowedEmail() });
}
