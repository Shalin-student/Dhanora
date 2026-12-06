export const PBKDF2_ITERATIONS: number;
export const PBKDF2_HASH_PREFIX: string;
export function derivePbkdf2Sha256Hex(
  password: string,
  salt: string,
  iterations?: number
): Promise<string>;
export function hashPasswordAdaptive(
  password: string,
  salt: string,
  iterations?: number
): Promise<string>;
export function verifyPasswordAdaptive(
  password: string,
  salt: string,
  storedHash: string
): Promise<{ valid: boolean; needsUpgrade: boolean }>;
