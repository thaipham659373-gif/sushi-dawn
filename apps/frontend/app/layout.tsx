import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import '@/app/globals.css';

const beVietnam = localFont({
  src: [
    { path: './fonts/be-vietnam-pro-400.ttf', weight: '400' },
    { path: './fonts/be-vietnam-pro-500.ttf', weight: '500' },
    { path: './fonts/be-vietnam-pro-600.ttf', weight: '600' },
    { path: './fonts/be-vietnam-pro-700.ttf', weight: '700' },
  ],
  variable: '--font-be-vietnam',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Sushi Dawn', template: '%s · Sushi Dawn' },
  description: 'Sushi Dawn — buffet sushi. Quét mã QR trên bàn để gọi món.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={beVietnam.variable}>
      <body>{children}</body>
    </html>
  );
}
