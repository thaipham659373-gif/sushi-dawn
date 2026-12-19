'use client';

import { useEffect } from 'react';
import { startInstallCapture } from '@/controllers/manager/install-prompt';

// Đăng ký service worker cho app quản lý (chỉ khi trình duyệt cho phép: https hoặc localhost)
// và bắt sự kiện cài app. Không vẽ gì ra màn hình.
export function PwaRegister() {
  useEffect(() => {
    startInstallCapture();
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/quan-ly-sw.js', { scope: '/quan-ly' }).catch(() => undefined);
  }, []);
  return null;
}
