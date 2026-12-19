// =============================================================================
// TIỆN ÍCH · Token, băm mật khẩu, hash và mã hóa biên nhận
// -----------------------------------------------------------------------------
// Sinh token ngẫu nhiên; băm / so mật khẩu bằng scrypt; chuẩn hóa + hash nội dung;
// mã hóa / giải mã biên nhận chống ghi trùng bằng AES-256-GCM.
// =============================================================================
import {
  randomBytes,
  createHash,
  scrypt as scryptCallback,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
} from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);
export const token = () => randomBytes(32).toString('base64url');
export const digest = (s: string) => createHash('sha256').update(s).digest();
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${key.toString('hex')}`;
}
export async function verifyPassword(password: string, encoded: string) {
  const [alg, salt, hex] = encoded.split('$');
  if (alg !== 'scrypt' || !salt || !hex || hex.length !== 128) return false;
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return timingSafeEqual(key, Buffer.from(hex, 'hex'));
}
export function canonical(v: any): string {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object')
    return (
      '{' +
      Object.keys(v)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(v[k]))
        .join(',') +
      '}'
    );
  return JSON.stringify(v);
}
function receiptKey() {
  const key = process.env.RECEIPT_ENCRYPTION_KEY;
  if (!key || !/^[a-f0-9]{64}$/i.test(key))
    throw new Error('RECEIPT_ENCRYPTION_KEY must be 32 random bytes encoded as 64 hex characters');
  return Buffer.from(key, 'hex');
}
export function encryptReceipt(value: any) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', receiptKey(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return {
    iv: iv.toString('hex'),
    tag: cipher.getAuthTag().toString('hex'),
    ciphertext: data.toString('base64'),
  };
}
export function decryptReceipt(value: any) {
  const d = createDecipheriv('aes-256-gcm', receiptKey(), Buffer.from(value.iv, 'hex'));
  d.setAuthTag(Buffer.from(value.tag, 'hex'));
  return JSON.parse(
    Buffer.concat([d.update(Buffer.from(value.ciphertext, 'base64')), d.final()]).toString(),
  );
}
