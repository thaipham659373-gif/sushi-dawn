import type { NextConfig } from 'next';

// Mọi request /api/* của trình duyệt đi qua Next rồi chuyển sang backend Express.
// Nhờ vậy frontend và API cùng một origin: cookie phiên (path /api/v1) và CSRF hoạt động
// mà không cần CORS. BACKEND_URL mặc định là backend chạy cùng máy.
const backend = process.env.BACKEND_URL ?? 'http://127.0.0.1:4000';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Tắt nén ở Next để luồng SSE (/api/v1/guest/events) không bị giữ lại trong bộ đệm nén.
  compress: false,
  // Tắt nút tròn "N" của Next ở góc dưới (chỉ có khi chạy dev) vì nó che tab "Thực đơn".
  // Lỗi khi code vẫn hiện bảng báo lỗi như thường.
  devIndicators: false,
  // Cho mở bản chạy thử (npm run dev) từ điện thoại cùng Wi-Fi qua IP của máy tính (192.168.x.x…).
  // Next 16 mặc định chặn tài nguyên dev khi truy cập bằng địa chỉ khác localhost. Chỉ có tác dụng
  // khi chạy dev, không ảnh hưởng bản build chạy thật.
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*'],
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
