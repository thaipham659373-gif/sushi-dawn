// ============================================================================
// models/password.ts — MẬT KHẨU NGẪU NHIÊN CHO TÀI KHOẢN NHÂN VIÊN
// ----------------------------------------------------------------------------
// Dùng ở màn quản lý Tài khoản nhân viên: PasswordField (nút tạo ngẫu nhiên),
// CreatePanel / ManagePanel (kiểm tra đủ độ dài PASSWORD_MIN).
// Ví dụ kết quả: "k7mp-x3ra-9ht2"
// ============================================================================

// Mật khẩu ban đầu / đặt lại cho nhân viên: backend yêu cầu ≥ 12 ký tự.
// Tạo ngẫu nhiên dạng "abcd-efgh-jkmn" (bỏ chữ dễ nhầm như l, 1, o, 0) để đọc cho nhân viên dễ.
// Các ký tự được phép dùng (đã bỏ i, l, o, 0, 1 vì dễ đọc nhầm)
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function randomPassword(): string {
  // lấy 12 số ngẫu nhiên an toàn từ trình duyệt
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  // mỗi số → một ký tự trong ALPHABET (chia lấy dư để không vượt quá độ dài)
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  // chia 12 ký tự thành 3 cụm 4 ký tự, nối bằng gạch ngang
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

// Độ dài tối thiểu của mật khẩu — khớp với backend
export const PASSWORD_MIN = 12;
