import type { Metadata } from 'next';
import { ManagerProvider } from '@/controllers/manager/ManagerProvider';
import { ManagerShell } from '@/views/manager/shell/ManagerShell';

// Thư mục (quan-tri) là "route group": không thêm gì vào URL. Mọi trang /quan-ly/...
// trừ /quan-ly/dang-nhap đều cần phiên quản lý và dùng chung khung có sidebar.
export const metadata: Metadata = { title: 'Quản lý' };

export default function ManagerLayout({ children }: { children: React.ReactNode }) {
  return (
    <ManagerProvider>
      <ManagerShell>{children}</ManagerShell>
    </ManagerProvider>
  );
}
