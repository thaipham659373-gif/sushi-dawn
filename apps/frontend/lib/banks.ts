// Mã BIN 6 số của ngân hàng (theo danh sách BIN của Ngân hàng Nhà nước). QR VietQR trên phiếu
// tạm tính cần đúng mã BIN + số tài khoản. Ngân hàng không có trong danh sách (ví dụ ngân hàng số)
// thì chọn "Ngân hàng khác" và tự nhập mã BIN.
export const BANKS: { bin: string; name: string }[] = [
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970405', name: 'Agribank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970416', name: 'ACB' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970423', name: 'TPBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970437', name: 'HDBank' },
  { bin: '970441', name: 'VIB' },
  { bin: '970443', name: 'SHB' },
  { bin: '970431', name: 'Eximbank' },
  { bin: '970426', name: 'MSB' },
  { bin: '970448', name: 'OCB' },
  { bin: '970440', name: 'SeABank' },
  { bin: '970449', name: 'LPBank' },
  { bin: '970428', name: 'Nam A Bank' },
  { bin: '970409', name: 'Bac A Bank' },
  { bin: '970454', name: 'BVBank (Bản Việt)' },
  { bin: '970452', name: 'KienlongBank' },
  { bin: '970412', name: 'PVcomBank' },
  { bin: '970425', name: 'ABBANK' },
  { bin: '970427', name: 'VietABank' },
  { bin: '970433', name: 'Vietbank' },
  { bin: '970438', name: 'BAOVIET Bank' },
  { bin: '970430', name: 'PGBank' },
  { bin: '970419', name: 'NCB' },
  { bin: '970400', name: 'Saigonbank' },
  { bin: '970429', name: 'SCB' },
  { bin: '970446', name: 'Co-opBank' },
  { bin: '970424', name: 'Shinhan Bank' },
  { bin: '970457', name: 'Woori Bank' },
  { bin: '970458', name: 'UOB' },
  { bin: '970410', name: 'Standard Chartered' },
  { bin: '970439', name: 'Public Bank' },
  { bin: '970459', name: 'CIMB' },
  { bin: '970434', name: 'Indovina Bank' },
  { bin: '970421', name: 'VRB' },
];

/** Tên chủ tài khoản theo kiểu ngân hàng in: bỏ dấu, viết hoa, gộp khoảng trắng. */
export function holderName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Ảnh QR VietQR (không kèm số tiền) để quét thử bằng app ngân hàng: app hiện tên chủ tài khoản thật. */
export function sampleQr(bin: string, accountNumber: string, holder: string): string {
  const url = new URL(`https://img.vietqr.io/image/${bin}-${accountNumber}-compact.png`);
  url.search = new URLSearchParams({ accountName: holder, addInfo: 'KIEM TRA QR' }).toString();
  return url.toString();
}
