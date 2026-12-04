import { GuestProvider } from './GuestProvider';
import { GuestShell } from './GuestShell';

// Thư mục (trong-ban) là "route group": không thêm gì vào URL, chỉ để các trang
// /ban/<mã>/thuc-don, /don, /hoa-don, /chat dùng chung phiên khách và khung giao diện.
export default async function InsideTableLayout({
  params,
  children,
}: {
  params: Promise<{ maBan: string }>;
  children: React.ReactNode;
}) {
  const { maBan } = await params;
  return (
    <GuestProvider tableCode={decodeURIComponent(maBan)}>
      <GuestShell>{children}</GuestShell>
    </GuestProvider>
  );
}
