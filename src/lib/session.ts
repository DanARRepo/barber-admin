import crypto from "crypto";
import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  SESSION_SECRET_FALLBACK,
  type SessionData,
} from "@/lib/session-shared";
export type { SessionData } from "@/lib/session-shared";

const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 horas
const SECRET = process.env.SESSION_SECRET || SESSION_SECRET_FALLBACK;

function sign(payload: string): string {
  return crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
}

function encode(session: SessionData): string {
  const body = Buffer.from(
    JSON.stringify({ ...session, exp: Date.now() + SESSION_TTL_SECONDS * 1000 })
  ).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decode(token: string): SessionData | null {
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  const expected = sign(body);
  const provided = Buffer.from(signature);
  const computed = Buffer.from(expected);
  if (provided.length !== computed.length || !crypto.timingSafeEqual(provided, computed)) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof data.exp !== "number" || data.exp < Date.now()) return null;
    return { userId: data.userId, shopId: data.shopId, role: data.role, name: data.name };
  } catch {
    return null;
  }
}

/** Emite la cookie de sesión firmada (httpOnly). */
export async function createSession(session: SessionData): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, encode(session), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

/** Lee y valida la sesión actual; devuelve null si no hay sesión válida. */
export async function getSession(): Promise<SessionData | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return decode(token);
}

/** Elimina la cookie de sesión. */
export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}
