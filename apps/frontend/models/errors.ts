// ============================================================================
// models/errors.ts — ĐỔI MÃ LỖI CỦA BACKEND THÀNH CÂU TIẾNG VIỆT
// ----------------------------------------------------------------------------
// Chỉ models/api.ts gọi file này (hàm messageFor). Màn hình không gọi trực tiếp:
// màn hình nhận câu tiếng Việt qua errorText(error) trong models/api.ts.
// Ví dụ: backend báo code 'TABLE_NOT_OPEN' → khách thấy "Bàn chưa được mở. Nhờ nhân viên mở bàn rồi thử lại."
// ============================================================================

// Backend trả thông báo lỗi (có cái tiếng Anh); frontend hiển thị tiếng Việt theo `code`.
// Thêm mã mới vào đây khi gặp. Mã không có trong bảng: nếu backend đã viết tiếng Việt thì
// dùng luôn câu đó, không thì dùng câu chung theo mã HTTP.
// Bảng tra: mã lỗi → câu tiếng Việt
const MESSAGES: Record<string, string> = {
  // không gửi được yêu cầu (mất Wi-Fi, máy chủ tắt) — do models/api.ts tự đặt
  NETWORK_ERROR: 'Mất kết nối mạng. Kiểm tra Wi-Fi rồi thử lại.',
  // lỗi 429: thử quá nhiều lần (ví dụ vào bàn sai khóa nhiều lần)
  RATE_LIMITED: 'Bạn thử quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.',
  // khách bấm quá nhanh liên tục
  GUEST_RATE_LIMIT: 'Bạn thao tác hơi nhanh, đợi vài giây rồi thử lại nhé.',
  // ô kiểm tra robot (Cloudflare Turnstile) không qua
  TURNSTILE_FAILED: 'Chưa xác minh được trình duyệt của bạn. Vui lòng thử lại.',
  // vào bàn khi nhân viên chưa mở lượt
  TABLE_NOT_OPEN: 'Bàn chưa được mở. Nhờ nhân viên mở bàn rồi thử lại.',
  // thiếu tên / số điện thoại khi vào bàn
  CUSTOMER_INFORMATION_REQUIRED: 'Vui lòng nhập tên và số điện thoại.',
  // dữ liệu gửi lên sai dạng
  VALIDATION_ERROR: 'Thông tin chưa hợp lệ, vui lòng kiểm tra lại.',
  // chưa đăng nhập / phiên đã hết (lỗi 401)
  UNAUTHENTICATED: 'Phiên gọi món đã kết thúc.',
  // không đủ quyền (lỗi 403)
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  // mã CSRF sai hoặc cũ
  CSRF_TOKEN: 'Phiên làm việc đã cũ, vui lòng tải lại trang.',
  // địa chỉ trang không khớp cấu hình máy chủ (CORS_ORIGIN)
  CSRF_ORIGIN: 'Địa chỉ trang không khớp cấu hình máy chủ, vui lòng tải lại trang.',
  // sửa/hủy đơn khi nhân viên đã duyệt
  ORDER_NOT_PENDING: 'Đơn đã được nhân viên xử lý, không sửa được nữa.',
  // bàn đã gửi yêu cầu thanh toán rồi
  PAYMENT_REQUESTED: 'Bàn đã yêu cầu thanh toán.',
  // nhắn tin khi lượt đã đóng
  CHAT_CLOSED: 'Cuộc trò chuyện đã đóng.',
  // gửi tin nhắn quá nhanh
  CHAT_RATE_LIMIT: 'Bạn gửi tin hơi nhanh, đợi một chút nhé.',
  // nhân viên dùng ngoài mạng của quán
  NETWORK_DENIED: 'Chức năng này chỉ dùng được trong mạng của quán.',
  // file/ảnh gửi lên quá lớn
  PAYLOAD_TOO_LARGE: 'Dữ liệu gửi lên quá lớn.',
  // lỗi 412: dữ liệu đã bị người khác sửa trước (ETag không khớp)
  PRECONDITION_FAILED: 'Dữ liệu đã được người khác thay đổi. Tải lại trang rồi thử lại.',
  // lỗi 428: thiếu ETag khi sửa
  PRECONDITION_REQUIRED: 'Dữ liệu đã thay đổi từ lần xem trước. Tải lại trang rồi thử lại.',
  // màn Nhận chuyển khoản: mã BIN ngân hàng sai
  INVALID_BANK_BIN: 'Mã BIN ngân hàng phải gồm đúng 6 chữ số.',
  // màn Nhận chuyển khoản: số tài khoản sai độ dài
  INVALID_BANK_ACCOUNT_NUMBER: 'Số tài khoản phải gồm 6–19 chữ số để tạo được QR.',
  // lỗi máy chủ (500)
  INTERNAL_ERROR: 'Hệ thống đang gặp sự cố, vui lòng thử lại sau.',
};

// Mẫu nhận biết câu có chữ tiếng Việt (có dấu) — để biết câu backend gửi có dùng được luôn không
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

// Chọn câu tiếng Việt cho một lỗi, thử lần lượt từ trên xuống:
//   code         : mã lỗi, ví dụ 'TABLE_NOT_OPEN'
//   status       : số lỗi HTTP, ví dụ 404
//   serverMessage: câu gốc backend gửi (có thể không có)
export function messageFor(code: string, status: number, serverMessage?: string): string {
  // 1. mã có trong bảng MESSAGES → dùng câu trong bảng
  if (MESSAGES[code]) return MESSAGES[code];
  // 2. backend đã viết sẵn câu tiếng Việt → dùng luôn câu đó
  if (serverMessage && VIETNAMESE.test(serverMessage)) return serverMessage;
  // 3. còn lại → câu chung theo số lỗi HTTP
  if (status === 429) return MESSAGES.RATE_LIMITED!;
  if (status === 401) return MESSAGES.UNAUTHENTICATED!;
  if (status === 404) return 'Không tìm thấy dữ liệu.';
  if (status === 409) return 'Dữ liệu vừa thay đổi, vui lòng tải lại rồi thử lại.';
  if (status >= 500) return MESSAGES.INTERNAL_ERROR!;
  // 4. không khớp gì → câu chung nhất
  return 'Có lỗi xảy ra, vui lòng thử lại.';
}
