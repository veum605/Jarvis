import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const COOKIE_NAME = "jarvis_gmail_token";
const STATE_COOKIE = "jarvis_gmail_state";
const CALLBACK_PATH = "/api/gmail/callback";

export function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = req.headers["x-forwarded-proto"] || "https";
  return process.env.GOOGLE_REDIRECT_URI || `${proto}://${host}${CALLBACK_PATH}`;
}

export function readCookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || "").split(";").map(part => {
      const index = part.indexOf("=");
      if (index < 0) return ["", ""];
      return [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())];
    }).filter(([key]) => key)
  );
}

function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/api/gmail; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function setStateCookie(res, value) {
  res.setHeader("Set-Cookie", cookie(STATE_COOKIE, value, 600));
}

export function clearStateCookie(res) {
  res.setHeader("Set-Cookie", cookie(STATE_COOKIE, "", 0));
}

function encryptionKey() {
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!secret) throw new Error("Ve Vercelu chybí GOOGLE_CLIENT_SECRET.");
  return createHash("sha256").update(`Jarvis Gmail token encryption v1:${secret}`).digest();
}

export function setTokenCookie(res, refreshToken) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(refreshToken, "utf8"), cipher.final()]);
  const value = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
  const current = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", [...(Array.isArray(current) ? current : current ? [current] : []), cookie(COOKIE_NAME, value, 60 * 60 * 24 * 180)]);
}

export function clearTokenCookie(res) {
  res.setHeader("Set-Cookie", cookie(COOKIE_NAME, "", 0));
}

export function getRefreshToken(req) {
  const value = readCookies(req)[COOKIE_NAME];
  if (!value) return null;
  try {
    const data = Buffer.from(value, "base64url");
    if (data.length < 29) return null;
    const iv = data.subarray(0, 12);
    const tag = data.subarray(12, 28);
    const encrypted = data.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export async function exchangeRefreshToken(refreshToken) {
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
    refresh_token: refreshToken,
    grant_type: "refresh_token"
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Google odmítl obnovit přístup.");
  }
  return data.access_token;
}

export async function googleFetch(url, accessToken) {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "Požadavek na Google API selhal.");
  return data;
}

export function requireMethod(req, res, method = "GET") {
  if (req.method !== method) {
    res.setHeader("Allow", method);
    res.status(405).json({ error: `Použijte metodu ${method}.` });
    return false;
  }
  return true;
}

export function missingConfig(res) {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    res.status(503).json({ error: "Ve Vercelu chybí GOOGLE_CLIENT_ID nebo GOOGLE_CLIENT_SECRET." });
    return true;
  }
  return false;
}
