import { safeHexEqual, sha256Hex } from './billingCore.mjs';

export const PBKDF2_ITERATIONS = 210000;
export const PBKDF2_HASH_PREFIX = 'pbkdf2_sha256';

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function derivePbkdf2Sha256Hex(password, salt, iterations = PBKDF2_ITERATIONS) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(String(password ?? '')),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: enc.encode(String(salt ?? '')),
      iterations,
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

export async function hashPasswordAdaptive(password, salt, iterations = PBKDF2_ITERATIONS) {
  const hex = await derivePbkdf2Sha256Hex(password, salt, iterations);
  return `${PBKDF2_HASH_PREFIX}$${iterations}$${hex}`;
}

export async function verifyPasswordAdaptive(password, salt, storedHash) {
  const target = String(storedHash || '');
  if (!target) return { valid: false, needsUpgrade: false };

  if (target.startsWith(`${PBKDF2_HASH_PREFIX}$`)) {
    const parts = target.split('$');
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const iterations = Number(parts[1]);
    const expectedHex = parts[2];
    if (!Number.isInteger(iterations) || iterations < 10000 || !expectedHex) {
      return { valid: false, needsUpgrade: false };
    }
    const candidateHex = await derivePbkdf2Sha256Hex(password, salt, iterations);
    const valid = safeHexEqual(candidateHex, expectedHex);
    return { valid, needsUpgrade: valid && iterations < PBKDF2_ITERATIONS };
  }

  // Legacy SHA-256 format (`${salt}:${password}`) — verify and signal transparent upgrade
  const legacyHex = await sha256Hex(`${salt}:${password}`);
  const valid = safeHexEqual(legacyHex, target);
  return { valid, needsUpgrade: valid };
}
