// =============================================================================
// TIỆN ÍCH · Tạo link ảnh VietQR theo tài khoản nhận tiền và số tiền còn thiếu
// -----------------------------------------------------------------------------
// Luồng: kiểm tra mã BIN / số tài khoản / số tiền -> tạo link kèm nội dung chuyển khoản
// -> trả link hoặc null.
// Lưu ý: tạo QR không có nghĩa là tiền đã vào tài khoản; nhân viên vẫn phải xác nhận.
// =============================================================================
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
