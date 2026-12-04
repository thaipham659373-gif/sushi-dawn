'use client';

// Bắt sự kiện "beforeinstallprompt" (Chrome / Edge / Android) để trang Cài app có nút "Cài app"
// thay vì phải tìm trong menu trình duyệt. Safari (iPhone) không có sự kiện này: hướng dẫn thủ công.

export type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferred: InstallEvent | null = null;
let installed = false;
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function startInstallCapture() {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // không hiện thanh gợi ý tự động; quản lý bấm nút ở trang Cài app
    deferred = e as InstallEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    emit();
  });
}

export const installState = () => ({ canPrompt: !!deferred, installed });

export function onInstallChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Mở hộp thoại cài đặt của trình duyệt; trả về true nếu quản lý đồng ý cài. */
export async function promptInstall() {
  if (!deferred) return false;
  const event = deferred;
  deferred = null;
  await event.prompt();
  const choice = await event.userChoice;
  emit();
  return choice.outcome === 'accepted';
}

/** Đang mở bằng app đã cài (cửa sổ riêng, không có thanh địa chỉ). */
export const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);
