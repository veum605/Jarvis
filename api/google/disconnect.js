import { clearGoogleSession } from "../../lib/google.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Použijte metodu POST." });
  clearGoogleSession(res);
  return res.status(200).json({ connected: false });
}
