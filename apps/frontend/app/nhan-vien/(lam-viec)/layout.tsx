import type { Metadata } from 'next';
import { StaffProvider } from '@/controllers/staff/StaffProvider';
import { StaffShell } from '@/views/staff/shell/StaffShell';

// Thư mục (lam-viec) là "route group": không thêm gì vào URL. Mọi trang /nhan-vien/...
// trừ /nhan-vien/dang-nhap đều cần phiên nhân viên và dùng chung khung có sidebar.
export const metadata: Metadata = { title: 'Nhân viên' };

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <StaffProvider>
      <StaffShell>{children}</StaffShell>
    </StaffProvider>
  );
}
