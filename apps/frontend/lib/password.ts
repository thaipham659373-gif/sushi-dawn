// Mật khẩu ban đầu / đặt lại cho nhân viên: backend yêu cầu ≥ 12 ký tự.
// Tạo ngẫu nhiên dạng "abcd-efgh-jkmn" (bỏ chữ dễ nhầm như l, 1, o, 0) để đọc cho nhân viên dễ.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function randomPassword(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export const PASSWORD_MIN = 12;
