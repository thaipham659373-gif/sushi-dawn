/**
 * GHI CHÚ ĐỌC MÃ — src/utils/serialization.ts
 * Vai trò: Chuyển dữ liệu nội bộ sang tên trường camelCase.
 * Luồng: Duyệt Date/mảng/object → chuyển thời gian và tên khóa snake_case → giữ các giá trị thích hợp → trả dữ liệu đã chuyển.
 * Điểm đọc: camel.
 */
export const camel = (v: any): any =>
  v instanceof Date
    ? v.toISOString()
    : Array.isArray(v)
      ? v.map(camel)
      : v && typeof v === 'object' && !Buffer.isBuffer(v)
        ? Object.fromEntries(
            Object.entries(v).map(([k, x]) => [
              k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()),
              camel(x),
            ]),
          )
        : v;
