/**
 * GHI CHÚ ĐỌC MÃ — src/utils/vietqr.ts
 * Vai trò: Tạo URL ảnh VietQR theo tài khoản và số tiền còn thiếu.
 * Luồng: Kiểm tra BIN/tài khoản/số tiền → tạo URL kèm nội dung chuyển khoản → trả URL hoặc null.
 * Lưu ý: Tạo QR không đồng nghĩa đã xác minh tiền vào tài khoản ngân hàng.
 * Điểm đọc: vietQr.
 */
export function vietQr(
  bank:
    | { bankBin?: string; bankName: string; accountNumber: string; accountHolder: string }
    | null
    | undefined,
  amount: string,
  reference: string,
) {
  if (!bank || !/^\d{1,13}$/.test(amount) || BigInt(amount) <= 0n) return null;
  const bin = bank.bankBin ?? (/^(Vietcombank|VCB|970436)$/i.test(bank.bankName) ? '970436' : '');
  if (!/^\d{6}$/.test(bin) || !/^\d{6,19}$/.test(bank.accountNumber)) return null;
  const url = new URL(
    'https://img.vietqr.io/image/' + bin + '-' + bank.accountNumber + '-compact.png',
  );
  url.search = new URLSearchParams({
    amount,
    addInfo: reference,
    accountName: bank.accountHolder,
  }).toString();
  return url.toString();
}
