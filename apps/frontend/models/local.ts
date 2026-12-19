// ============================================================================
// models/local.ts — GHI NHỚ DỮ LIỆU NHỎ TRÊN MÁY KHÁCH (localStorage của trình duyệt)
// ----------------------------------------------------------------------------
// Dữ liệu ở đây còn nguyên khi tắt trình duyệt mở lại, nhưng chỉ nằm trên MÁY ĐÓ.
// Dùng ở: EntryScreen (link QR, tên + SĐT), MenuScreen (giỏ món),
//         GuestProvider, GuestShell, ChatScreen (giỏ món, chấm tin mới).
// ============================================================================

// Dữ liệu nhỏ lưu trên máy khách (localStorage). Không lưu cookie/token ở đây.
// Bọc try/catch vì Safari ẩn danh hoặc bộ nhớ đầy có thể ném lỗi.

// Đọc một mục đã lưu theo tên khóa; chưa có hoặc lỗi → null.
// Ví dụ (EntryScreen.tsx dòng 69): readLocal(keys.lastQr) → { code: 'B17', k: 'abc123' }
export function readLocal<T>(key: string): T | null {
  try {
    // lấy chữ đã lưu theo khóa, ví dụ khóa 'sd:qr'
    const raw = window.localStorage.getItem(key);
    // có → đổi chữ JSON về dữ liệu; không có → null
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    // trình duyệt chặn (ẩn danh) hoặc dữ liệu hỏng → coi như chưa lưu
    return null;
  }
}

// Lưu một mục theo tên khóa; truyền null / undefined thì XÓA mục đó.
// Ví dụ (EntryScreen.tsx dòng 73): writeLocal(keys.lastQr, { code: 'B17', k: 'abc123' })
export function writeLocal(key: string, value: unknown) {
  try {
    // giá trị rỗng → xóa khóa khỏi máy
    if (value === null || value === undefined) window.localStorage.removeItem(key);
    // còn lại → đổi dữ liệu thành chữ JSON rồi lưu
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* bỏ qua: chỉ là tiện ích */
  }
}

// Tên các khóa đang dùng — gom một chỗ để không gõ sai tên ở các màn khác nhau
export const keys = {
  /** Link QR gần nhất {code, k}: để quay lại bước nhập tên khi phiên kết thúc. */
  // → 'sd:qr' — dùng ở EntryScreen
  lastQr: 'sd:qr',
  /** Tên + SĐT lần trước để điền sẵn. */
  // → 'sd:khach' — dùng ở EntryScreen
  guest: 'sd:khach',
  /** Giỏ món theo lượt. */
  // → 'sd:gio:<mã lượt>' — mỗi lượt ăn một giỏ riêng; dùng ở MenuScreen, GuestProvider
  cart: (visitId: string) => `sd:gio:${visitId}`,
  /** Thời điểm đã đọc chat lần cuối, để hiện chấm tin mới. */
  // → 'sd:chat-doc:<mã lượt>' — dùng ở ChatScreen, GuestShell, GuestProvider
  chatRead: (visitId: string) => `sd:chat-doc:${visitId}`,
};
