// Generates a PBKDF2 hash compatible with apps/api/src/lib/password.ts
// Usage: node scripts/hash-password.mjs demo1234
import { webcrypto } from 'node:crypto';

const password = process.argv[2] ?? 'demo1234';
const iterations = 10000;
const salt = webcrypto.getRandomValues(new Uint8Array(16));
const key = await webcrypto.subtle.importKey(
  'raw',
  new TextEncoder().encode(password),
  'PBKDF2',
  false,
  ['deriveBits'],
);
const bits = await webcrypto.subtle.deriveBits(
  { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
  key,
  256,
);
console.log(
  `pbkdf2$${iterations}$${Buffer.from(salt).toString('base64')}$${Buffer.from(bits).toString('base64')}`,
);
