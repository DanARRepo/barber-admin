import {
  SESSION_SECRET_FALLBACK,
  type SessionData,
} from '@/lib/session-shared';

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function signaturesMatch(provided: string, expected: string): boolean {
  if (provided.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < provided.length; index += 1) {
    difference |= provided.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

export async function verifySessionToken(token: string): Promise<SessionData | null> {
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;

  try {
    const secret = process.env.SESSION_SECRET || SESSION_SECRET_FALLBACK;
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signed = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
    if (!signaturesMatch(signature, encodeBase64Url(new Uint8Array(signed)))) return null;

    const data = JSON.parse(new TextDecoder().decode(decodeBase64Url(payload)));
    if (
      typeof data.exp !== 'number' ||
      data.exp <= Date.now() ||
      typeof data.userId !== 'string' ||
      typeof data.shopId !== 'string' ||
      typeof data.name !== 'string' ||
      (data.role !== 'admin' && data.role !== 'barber')
    ) {
      return null;
    }

    return {
      userId: data.userId,
      shopId: data.shopId,
      role: data.role,
      name: data.name,
    };
  } catch {
    return null;
  }
}
