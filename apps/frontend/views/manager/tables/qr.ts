import QRCode from 'qrcode';

/** Ảnh QR (PNG data URL) tạo ngay trong trình duyệt: link có khóa bàn không gửi ra dịch vụ ngoài. */
export const qrImage = (url: string) =>
  QRCode.toDataURL(url, {
    width: 640,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#14241dff', light: '#ffffffff' },
  });

/** Link trỏ về máy đang chạy (localhost) thì điện thoại quét không mở được. */
export const isLocalUrl = (url: string) => {
  try {
    return ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
};
