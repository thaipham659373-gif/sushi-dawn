import type { Metadata } from 'next';
import { LoginScreen } from './LoginScreen';

export const metadata: Metadata = { title: 'Đăng nhập nhân viên' };

// S01 · Đăng nhập nhân viên. `?tiep=` là trang cần quay lại sau khi đăng nhập
// (StaffProvider gắn vào khi phiên hết hạn giữa chừng).
export default async function StaffLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ tiep?: string | string[] }>;
}) {
  const { tiep } = await searchParams;
  const next =
    typeof tiep === 'string' && tiep.startsWith('/nhan-vien') && !tiep.startsWith('//') ? tiep : '/nhan-vien';
  return <LoginScreen next={next} />;
}
