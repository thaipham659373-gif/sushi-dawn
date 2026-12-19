import type { Metadata } from 'next';
import { LoginForm } from '@/views/shared/login/LoginForm';
import { NetworkDenied } from '@/views/staff/network/NetworkDenied';

export const metadata: Metadata = { title: 'Đăng nhập nhân viên' };

// S01 · Đăng nhập nhân viên. Giao diện dùng chung ở views/shared/login/LoginForm.
// `?tiep=` là trang cần quay lại sau khi đăng nhập (StaffProvider gắn vào khi phiên hết hạn giữa chừng).
export default async function StaffLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ tiep?: string | string[] }>;
}) {
  const { tiep } = await searchParams;
  const next =
    typeof tiep === 'string' && tiep.startsWith('/nhan-vien') && !tiep.startsWith('//') ? tiep : '/nhan-vien';
  return <LoginForm role="staff" next={next} networkDenied={<NetworkDenied />} />;
}
