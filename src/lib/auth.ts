// Simple demo login: one shared HR password (HR_PASSWORD, default "demo1234").
// The session cookie holds an HMAC of a fixed value, so it can't be forged
// without knowing SESSION_SECRET. Replace with Supabase Auth for real users.

export const SESSION_COOKIE = "hr_session";

function secret() {
  return process.env.SESSION_SECRET || "dev-only-change-me-" + (process.env.HR_PASSWORD || "demo1234");
}

export function hrPassword() {
  return process.env.HR_PASSWORD || "demo1234";
}

async function hmac(value: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(value));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function makeSessionToken() {
  return hmac("hr-authenticated");
}

export async function isValidSession(token: string | undefined) {
  if (!token) return false;
  return token === (await makeSessionToken());
}
