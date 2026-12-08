import crypto from "node:crypto";

const COOKIE_NAME = "jarvis_gmail_session";
const STATE_COOKIE = "jarvis_gmail_oauth_state";
const ALLOWED_EMAIL = "ge.web3.global@gmail.com";

export function getRedirectUri() {
  // Prefer an explicit override. For Vercel previews use the stable branch alias,
  // not the one-off deployment URL. Production uses the project's production URL.
  const explicit = process.env.GOOGLE_REDIRECT_URI;
  if (explicit) return explicit;

  const host = process.env.VERCEL_ENV === "production"
    ? (process.env.VERCEL_PROJECT_PRODUCTION_URL || "jarvis-jet-alpha.vercel.app")
    : (process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL);

  if (!host) return "https://jarvis-jet-alpha.vercel.app/api/gmail/callback";
  return `https://${host}/api/gmail/callback`;
}

export function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").map((part) => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())];
  }).filter(([key]) => key));
}

function encryptionKey() {
  if (!process.env.GOOGLE_CLIENT_SECRET) throw new Error("Chybí GOOGLE_CLIENT_SECRET.");
  return crypto.createHash("sha256").update(process.env.GOOGLE_CLIENT_SECRET).digest();
}

export function sealSession(session) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(session), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function openSession(value) {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8"));
  } catch {
    return null;
  }
}

export function sessionCookie(session) {
  return `${COOKIE_NAME}=${encodeURIComponent(sealSession(session))}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`;
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export function stateCookie(state) {
  return `${STATE_COOKIE}=${encodeURIComponent(state)}; HttpOnly; Secure; SameSite=Lax; Path=/api/gmail/callback; Max-Age=600`;
}

export function clearStateCookie() {
  return `${STATE_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/api/gmail/callback; Max-Age=0`;
}

export function allowedEmail() {
  return ALLOWED_EMAIL;
}

export async function getSession(req, res) {
  const cookies = parseCookies(req);
  const session = openSession(cookies[COOKIE_NAME]);
  if (!session?.refresh_token || session.email !== ALLOWED_EMAIL) return null;

  if (session.expires_at && session.expires_at > Date.now() + 60_000 && session.access_token) {
    return session;
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: session.refresh_token,
      grant_type: "refresh_token"
    })
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Přístup ke Google vypršel. Připojte Gmail znovu.");
  const updated = { ...session, access_token: data.access_token, expires_at: Date.now() + (data.expires_in || 3600) * 1000 };
  res.setHeader("Set-Cookie", sessionCookie(updated));
  return updated;
}

export async function gmailFetch(path, accessToken) {
  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || "Gmail API požadavek selhal.");
  return data;
}
