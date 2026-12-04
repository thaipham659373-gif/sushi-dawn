const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
});

/** 19:05 theo giờ Việt Nam, dù điện thoại khách đặt múi giờ nào. */
export const clock = (iso: string) => timeFormat.format(new Date(iso));

/** Số phút còn lại (làm tròn lên), âm nếu đã quá hạn. */
export const minutesLeft = (deadlineIso: string, nowMs: number) =>
  Math.ceil((Date.parse(deadlineIso) - nowMs) / 60_000);

const money = new Intl.NumberFormat('vi-VN');
/** Backend gửi tiền là chuỗi số nguyên VND, ví dụ "300000" → "300.000đ". */
export const vnd = (value: string | number) => money.format(Number(value)) + 'đ';

/** Mô tả món từ file nhập Excel có dòng "Mã nguồn thực đơn: MN-001" chỉ dùng nội bộ. */
export const guestDescription = (description: string | null) =>
  (description ?? '')
    .split('\n')
    .filter((line) => !/^Mã nguồn thực đơn:/i.test(line.trim()))
    .join(' ')
    .replace(/^Nguyên liệu:\s*/i, '')
    .trim();
