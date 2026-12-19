// ============================================================================
// views/shared/format.ts — ĐỊNH DẠNG GIỜ, TIỀN, MÔ TẢ MÓN ĐỂ HIỆN LÊN MÀN HÌNH
// ----------------------------------------------------------------------------
// clock()            "2026-12-09T12:05:00Z" → "19:05"        (giờ Việt Nam)
// minutesLeft()      hạn gọi món → số phút còn lại          (đồng hồ "Còn 45 phút")
// vnd()              "300000" → "300.000đ"
// guestDescription() bỏ dòng mã nội bộ khỏi mô tả món
// Dùng ở hầu hết các màn có giờ hoặc tiền (bill, đơn, thực đơn, báo cáo...).
// ============================================================================

// Bộ định dạng giờ:phút kiểu Việt Nam, 24 giờ, LUÔN theo múi giờ Việt Nam
const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
});

/** 19:05 theo giờ Việt Nam, dù điện thoại khách đặt múi giờ nào. */
// vào: thời điểm dạng ISO từ backend; ra: "19:05"
export const clock = (iso: string) => timeFormat.format(new Date(iso));

/** Số phút còn lại (làm tròn lên), âm nếu đã quá hạn. */
// (hạn - bây giờ) tính bằng mili giây ÷ 60.000 = số phút; Math.ceil làm tròn lên (44,2 → 45)
export const minutesLeft = (deadlineIso: string, nowMs: number) =>
  Math.ceil((Date.parse(deadlineIso) - nowMs) / 60_000);

// Bộ định dạng số kiểu Việt Nam: 300000 → "300.000"
const money = new Intl.NumberFormat('vi-VN');
/** Backend gửi tiền là chuỗi số nguyên VND, ví dụ "300000" → "300.000đ". */
export const vnd = (value: string | number) => money.format(Number(value)) + 'đ';

/** Mô tả món từ file nhập Excel có dòng "Mã nguồn thực đơn: MN-001" chỉ dùng nội bộ. */
// Ví dụ: "Nguyên liệu: cơm, cá hồi\nMã nguồn thực đơn: MN-001" → "cơm, cá hồi"
export const guestDescription = (description: string | null) =>
  // không có mô tả → chuỗi rỗng
  (description ?? '')
    // tách theo từng dòng
    .split('\n')
    // bỏ dòng "Mã nguồn thực đơn: ..."
    .filter((line) => !/^Mã nguồn thực đơn:/i.test(line.trim()))
    // ghép lại thành một dòng
    .join(' ')
    // bỏ chữ "Nguyên liệu:" ở đầu cho gọn
    .replace(/^Nguyên liệu:\s*/i, '')
    .trim();
