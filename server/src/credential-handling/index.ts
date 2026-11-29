import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { passwordAccounts } from '../data-access/index';

const KEY_BYTES = 64;
const SALT_BYTES = 16;
const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const DUMMY_SALT = Buffer.from('4f2f6e5740e41023c08d52b97fbd6044', 'hex');

export interface AccountStudent {
  studentId: string;
  displayName: string;
  timeZone: string;
  email: string;
}

export interface RegistrationInput {
  displayName: unknown;
  email: unknown;
  password: unknown;
}

export type RegistrationResult =
  | { status: 'created'; student: AccountStudent }
  | { status: 'duplicate-email' }
  | { status: 'invalid'; fieldErrors: Record<string, string> };

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function passwordError(value: unknown): string | null {
  if (typeof value !== 'string') return 'Enter a password.';
  const length = Array.from(value).length;
  if (length < 12) return 'Use at least 12 characters.';
  if (length > 128) return 'Use no more than 128 characters.';
  return null;
}

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_BYTES, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
      maxmem: SCRYPT_MAXMEM
    }, (error, key) => error ? reject(error) : resolve(key));
  });
}

async function encodePassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${key.toString('hex')}`;
}

function decodeHash(encoded: string): { salt: Buffer; key: Buffer } | null {
  const match = /^scrypt\$32768\$8\$1\$([0-9a-f]{32})\$([0-9a-f]{128})$/.exec(encoded);
  if (!match) return null;
  return { salt: Buffer.from(match[1]!, 'hex'), key: Buffer.from(match[2]!, 'hex') };
}

async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parsed = decodeHash(encoded);
  const key = await deriveKey(password, parsed?.salt ?? DUMMY_SALT);
  return parsed !== null && timingSafeEqual(key, parsed.key);
}

/** Credential operations for password-backed D4 accounts; SQL stays in the public DAL group. */
export const credentialHandling = {
  async register(input: RegistrationInput): Promise<RegistrationResult> {
    const fieldErrors: Record<string, string> = {};
    const email = normalizeEmail(input.email);
    if (!email) fieldErrors.email = 'Enter a valid email address.';
    if (typeof input.displayName !== 'string' || input.displayName.trim().length < 1 || input.displayName.trim().length > 100) {
      fieldErrors.displayName = 'Enter a name between 1 and 100 characters.';
    }
    const issue = passwordError(input.password);
    if (issue) fieldErrors.password = issue;
    const timeZone = 'Asia/Karachi';
    if (Object.keys(fieldErrors).length > 0 || !email || typeof input.password !== 'string' || typeof input.displayName !== 'string') {
      return { status: 'invalid', fieldErrors };
    }

    const displayName = input.displayName.trim();
    const passwordHash = await encodePassword(input.password);
    const student = await passwordAccounts.create({ email, displayName, timeZone, passwordHash });
    return student ? { status: 'created', student } : { status: 'duplicate-email' };
  },

  async authenticate(emailValue: unknown, passwordValue: unknown): Promise<AccountStudent | null> {
    const email = normalizeEmail(emailValue);
    const password = typeof passwordValue === 'string' && Array.from(passwordValue).length <= 128
      ? passwordValue
      : '';
    if (!email) {
      await verifyPassword(password, 'invalid-format');
      return null;
    }

    const account = await passwordAccounts.findByEmail(email);
    if (!account) {
      await verifyPassword(password, 'invalid-format');
      return null;
    }

    const valid = await verifyPassword(password, account.passwordHash);
    const locked = account.lockedUntil !== null && account.lockedUntil.getTime() > Date.now();
    if (!valid || locked) {
      if (!locked) await passwordAccounts.recordFailedAttempt(account.studentId);
      return null;
    }
    await passwordAccounts.clearFailedAttempts(account.studentId);
    return {
      studentId: account.studentId,
      displayName: account.displayName,
      timeZone: account.timeZone,
      email: account.email
    };
  }
};
