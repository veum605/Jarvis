import { clearTokenCookie, requireMethod } from "../../lib/gmail.js";

export default function handler(req, res) {
  if (!requireMethod(req, res, "POST")) return;
  clearTokenCookie(res);
  return res.status(200).json({ connected: false });
}
