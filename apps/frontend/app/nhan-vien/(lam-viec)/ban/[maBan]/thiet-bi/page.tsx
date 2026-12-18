import type { Metadata } from 'next';
import { DevicesScreen } from '@/views/staff/devices/DevicesScreen';

export const metadata: Metadata = { title: 'Thiết bị của bàn' };

// /nhan-vien/ban/<mã bàn>/thiet-bi → S06/S08: máy khách đã vào bàn, thu hồi, sửa tên/SĐT.
export default async function DevicesPage({ params }: { params: Promise<{ maBan: string }> }) {
  const { maBan } = await params;
  return <DevicesScreen code={decodeURIComponent(maBan)} />;
}
