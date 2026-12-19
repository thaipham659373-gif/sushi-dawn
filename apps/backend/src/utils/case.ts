// =============================================================================
// TIỆN ÍCH · Đổi tên trường snake_case (CSDL) sang camelCase (JSON cho giao diện)
// -----------------------------------------------------------------------------
// Áp dụng đệ quy cho object / mảng; ngày giờ đổi sang chuỗi ISO. View JSON và SSE dùng hàm này.
// =============================================================================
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
