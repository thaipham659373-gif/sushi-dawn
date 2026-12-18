import type { Metadata } from 'next';
import { PwaRegister } from '@/controllers/manager/PwaRegister';

// Toàn bộ /quan-ly (cả trang đăng nhập) là một app cài được lên điện thoại / máy tính (PWA, M26).
export const metadata: Metadata = {
  manifest: '/quan-ly/manifest.webmanifest',
  applicationName: 'Sushi Dawn · Quản lý',
  appleWebApp: { capable: true, title: 'SD Quản lý', statusBarStyle: 'default' },
  // Khai báo lại biểu tượng tab: đặt `icons` ở đây sẽ thay phần icons của layout gốc.
  icons: { icon: '/icon.svg', apple: '/quan-ly/apple-touch-icon.png' },
};

export default function ManagerAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PwaRegister />
      {children}
    </>
  );
}
