// Backend trả thông báo lỗi (có cái tiếng Anh); frontend hiển thị tiếng Việt theo `code`.
// Thêm mã mới vào đây khi gặp. Mã không có trong bảng: nếu backend đã viết tiếng Việt thì
// dùng luôn câu đó, không thì dùng câu chung theo mã HTTP.
const MESSAGES: Record<string, string> = {
  NETWORK_ERROR: 'Mất kết nối mạng. Kiểm tra Wi-Fi rồi thử lại.',
  RATE_LIMITED: 'Bạn thử quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.',
  GUEST_RATE_LIMIT: 'Bạn thao tác hơi nhanh, đợi vài giây rồi thử lại nhé.',
  TURNSTILE_FAILED: 'Chưa xác minh được trình duyệt của bạn. Vui lòng thử lại.',
  TABLE_NOT_OPEN: 'Bàn chưa được mở. Nhờ nhân viên mở bàn rồi thử lại.',
  CUSTOMER_INFORMATION_REQUIRED: 'Vui lòng nhập tên và số điện thoại.',
  VALIDATION_ERROR: 'Thông tin chưa hợp lệ, vui lòng kiểm tra lại.',
  UNAUTHENTICATED: 'Phiên gọi món đã kết thúc.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  CSRF_TOKEN: 'Phiên làm việc đã cũ, vui lòng tải lại trang.',
  CSRF_ORIGIN: 'Địa chỉ trang không khớp cấu hình máy chủ, vui lòng tải lại trang.',
  ORDER_NOT_PENDING: 'Đơn đã được nhân viên xử lý, không sửa được nữa.',
  PAYMENT_REQUESTED: 'Bàn đã yêu cầu thanh toán.',
  CHAT_CLOSED: 'Cuộc trò chuyện đã đóng.',
  CHAT_RATE_LIMIT: 'Bạn gửi tin hơi nhanh, đợi một chút nhé.',
  NETWORK_DENIED: 'Chức năng này chỉ dùng được trong mạng của quán.',
  PAYLOAD_TOO_LARGE: 'Dữ liệu gửi lên quá lớn.',
  PRECONDITION_FAILED: 'Dữ liệu đã được người khác thay đổi. Tải lại trang rồi thử lại.',
  PRECONDITION_REQUIRED: 'Dữ liệu đã thay đổi từ lần xem trước. Tải lại trang rồi thử lại.',
  INVALID_BANK_BIN: 'Mã BIN ngân hàng phải gồm đúng 6 chữ số.',
  INVALID_BANK_ACCOUNT_NUMBER: 'Số tài khoản phải gồm 6–19 chữ số để tạo được QR.',
  INTERNAL_ERROR: 'Hệ thống đang gặp sự cố, vui lòng thử lại sau.',
};

const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function messageFor(code: string, status: number, serverMessage?: string): string {
  if (MESSAGES[code]) return MESSAGES[code];
  if (serverMessage && VIETNAMESE.test(serverMessage)) return serverMessage;
  if (status === 429) return MESSAGES.RATE_LIMITED!;
  if (status === 401) return MESSAGES.UNAUTHENTICATED!;
  if (status === 404) return 'Không tìm thấy dữ liệu.';
  if (status === 409) return 'Dữ liệu vừa thay đổi, vui lòng tải lại rồi thử lại.';
  if (status >= 500) return MESSAGES.INTERNAL_ERROR!;
  return 'Có lỗi xảy ra, vui lòng thử lại.';
}
