'use client';

// ============================================================================
// controllers/manager/install-prompt.ts — NÚT "CÀI APP" CỦA APP QUẢN LÝ (PWA)
// ----------------------------------------------------------------------------
// Dùng ở: PwaRegister.tsx (bắt đầu lắng nghe khi mở /quan-ly),
//         SettingsScreen.tsx (màn Cài app & tài khoản: hiện nút, bấm để cài).
// Thứ tự chạy: startInstallCapture() → trình duyệt báo "cài được" → màn Cài app đọc installState()
//              → quản lý bấm nút → promptInstall() mở hộp thoại cài của trình duyệt.
// ============================================================================

// Bắt sự kiện "beforeinstallprompt" (Chrome / Edge / Android) để trang Cài app có nút "Cài app"
// thay vì phải tìm trong menu trình duyệt. Safari (iPhone) không có sự kiện này: hướng dẫn thủ công.

// Dạng sự kiện trình duyệt gửi khi trang cài được:
//   prompt()   : mở hộp thoại cài
//   userChoice : kết quả người dùng chọn ('accepted' = đồng ý cài, 'dismissed' = bỏ qua)
export type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

// sự kiện "cài được" đang giữ lại, chờ quản lý bấm nút
let deferred: InstallEvent | null = null;
// đã cài xong chưa
let installed = false;
// đã bắt đầu lắng nghe chưa (chỉ bắt đầu 1 lần)
let started = false;
// danh sách màn hình đang chờ được báo khi trạng thái cài thay đổi
const listeners = new Set<() => void>();
// báo cho tất cả màn hình đang chờ
const emit = () => listeners.forEach((fn) => fn());

// Bắt đầu lắng nghe 2 sự kiện của trình duyệt — gọi từ PwaRegister.tsx
export function startInstallCapture() {
  // đã chạy rồi, hoặc đang chạy trên máy chủ (không có window) → thôi
  if (started || typeof window === 'undefined') return;
  started = true;
  // sự kiện 1: trình duyệt báo "trang này cài được"
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // không hiện thanh gợi ý tự động; quản lý bấm nút ở trang Cài app
    // giữ sự kiện lại để lát nữa mở hộp thoại cài
    deferred = e as InstallEvent;
    emit();
  });
  // sự kiện 2: đã cài xong
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    emit();
  });
}

// Trạng thái hiện tại: { canPrompt: có hiện nút "Cài app" được không, installed: đã cài chưa }
export const installState = () => ({ canPrompt: !!deferred, installed });

// Màn hình đăng ký nhận báo khi trạng thái cài thay đổi; trả về hàm hủy đăng ký
export function onInstallChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Mở hộp thoại cài đặt của trình duyệt; trả về true nếu quản lý đồng ý cài. */
export async function promptInstall() {
  // chưa có sự kiện "cài được" → không làm gì
  if (!deferred) return false;
  // lấy sự kiện ra dùng (mỗi sự kiện chỉ dùng được 1 lần)
  const event = deferred;
  deferred = null;
  // mở hộp thoại cài và chờ người dùng chọn
  await event.prompt();
  const choice = await event.userChoice;
  emit();
  return choice.outcome === 'accepted';
}

/** Đang mở bằng app đã cài (cửa sổ riêng, không có thanh địa chỉ). */
// Android/máy tính: kiểu hiển thị 'standalone'; iPhone: navigator.standalone === true
export const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);
