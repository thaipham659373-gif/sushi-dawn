// Dữ liệu nhỏ lưu trên máy khách (localStorage). Không lưu cookie/token ở đây.
// Bọc try/catch vì Safari ẩn danh hoặc bộ nhớ đầy có thể ném lỗi.

export function readLocal<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* bỏ qua: chỉ là tiện ích */
  }
}

export const keys = {
  /** Link QR gần nhất {code, k}: để quay lại bước nhập tên khi phiên kết thúc. */
  lastQr: 'sd:qr',
  /** Tên + SĐT lần trước để điền sẵn. */
  guest: 'sd:khach',
  /** Giỏ món theo lượt. */
  cart: (visitId: string) => `sd:gio:${visitId}`,
  /** Thời điểm đã đọc chat lần cuối, để hiện chấm tin mới. */
  chatRead: (visitId: string) => `sd:chat-doc:${visitId}`,
};
