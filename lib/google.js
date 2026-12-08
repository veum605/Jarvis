import crypto from "node:crypto";

const COOKIE_NAME = "jarvis_google_session";
const STATE_COOKIE = "jarvis_google_oauth_state";
const VERIFIER_COOKIE = "jarvis_google_pkce";

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Chybí serverová proměnná ${name}.`);
  return value;
}

function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").map((part) => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())];
  }).filter(([key]) => key));
}

function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function setCookie(res, value) {
  const current = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", [...(Array.isArray(current) ? current : current ? [current] : []), value]);
}

export function clearOAuthCookies(res) {
  setCookie(res, cookie(STATE_COOKIE, "", 0));
  setCookie(res, cookie(VERIFIER_COOKIE, "", 0));
}

export function newOAuthState(res, state, verifier) {
  setCookie(res, cookie(STATE_COOKIE, state, 600));
  setCookie(res, cookie(VERIFIER_COOKIE, verifier, 600));
}

export function readOAuthCookies(req) {
  const cookies = parseCookies(req);
  return { state: cookies[STATE_COOKIE], verifier: cookies[VERIFIER_COOKIE] };
}

function encryptionKey() {
  return crypto.createHash("sha256").update(env("GOOGLE_SESSION_SECRET")).digest();
}

function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

function decrypt(value) {
  const raw = Buffer.from(value, "base64url");
  if (raw.length < 29) throw new Error("Neplatná relace Google.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8"));
}

export function saveGoogleSession(res, session) {
  setCookie(res, cookie(COOKIE_NAME, encrypt(session), 60 * 60 * 24 * 30));
}

export function clearGoogleSession(res) {
  setCookie(res, cookie(COOKIE_NAME, "", 0));
}

export function allowedEmail() {
  return (process.env.GOOGLE_ALLOWED_EMAIL || "ge.web3.global@gmail.com").toLowerCase();
}

export async function getGoogleSession(req) {
  const value = parseCookies(req)[COOKIE_NAME];
  if (!value) return null;
  try {
    const session = decrypt(value);
    if (!session.email || session.email.toLowerCase() !== allowedEmail()) return null;
    return session;
  } catch {
    return null;
  }
}

export async function getGoogleAccess(req, res) {
  const session = await getGoogleSession(req);
  if (!session) throw new Error("Google účet není připojen. Nejprve se přihlaste.");
  if (session.expires_at > Date.now() + 60_000) return { token: session.access_token, session };

  if (!session.refresh_token) throw new Error("Přihlášení Google vypršelo. Připojte účet znovu.");
  const body = new URLSearchParams({
    client_id: env("GOOGLE_OAUTH_CLIENT_ID"),
    client_secret: env("GOOGLE_OAUTH_CLIENT_SECRET"),
    refresh_token: session.refresh_token,
    grant_type: "refresh_token"
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Google odmítl obnovit přihlášení. Připojte účet znovu.");
  const updated = { ...session, access_token: data.access_token, expires_at: Date.now() + (data.expires_in || 3600) * 1000 };
  saveGoogleSession(res, updated);
  return { token: updated.access_token, session: updated };
}

export async function googleFetch(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || "Požadavek na Google API selhal.";
    throw new Error(message);
  }
  return data;
}

export function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader("Location", location);
  res.end();
}

export function googleOAuthConfig() {
  return {
    clientId: env("GOOGLE_OAUTH_CLIENT_ID"),
    clientSecret: env("GOOGLE_OAUTH_CLIENT_SECRET"),
    redirectUri: env("GOOGLE_OAUTH_REDIRECT_URI")
  };
}

export function safeEqual(a, b) {
  if (!a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
