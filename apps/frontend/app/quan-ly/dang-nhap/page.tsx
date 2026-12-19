import type { Metadata } from 'next';
import { LoginForm } from '@/views/shared/login/LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập quản lý' };

// M01 · Đăng nhập quản lý. Giao diện dùng chung ở views/shared/login/LoginForm.
// `?tiep=` là trang cần quay lại sau khi đăng nhập (ManagerProvider gắn vào khi phiên hết hạn giữa chừng).
export default async function ManagerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ tiep?: string | string[] }>;
}) {
  const { tiep } = await searchParams;
  const next =
    typeof tiep === 'string' && tiep.startsWith('/quan-ly') && !tiep.startsWith('//') ? tiep : '/quan-ly';
  return <LoginForm role="manager" next={next} />;
}
