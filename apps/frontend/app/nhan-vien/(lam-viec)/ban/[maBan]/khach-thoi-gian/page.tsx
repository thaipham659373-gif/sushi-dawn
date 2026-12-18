import type { Metadata } from 'next';
import { GuestTimeScreen } from '@/views/staff/guest-time/GuestTimeScreen';

export const metadata: Metadata = { title: 'Khách & thời gian' };

// /nhan-vien/ban/<mã bàn>/khach-thoi-gian → S09–S15: khách, vé, nâng gói, gia hạn.
export default async function GuestTimePage({ params }: { params: Promise<{ maBan: string }> }) {
  const { maBan } = await params;
  return <GuestTimeScreen code={decodeURIComponent(maBan)} />;
}
