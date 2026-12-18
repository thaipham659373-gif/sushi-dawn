import type { Metadata } from 'next';
import { BillScreen } from '@/views/staff/bill/BillScreen';

export const metadata: Metadata = { title: 'Bill & thu tiền' };

// /nhan-vien/ban/<mã bàn>/bill → S25–S35: chốt bill, phiếu tạm tính, thu tiền, đã thu đủ, đóng lượt.
export default async function BillPage({ params }: { params: Promise<{ maBan: string }> }) {
  const { maBan } = await params;
  return <BillScreen code={decodeURIComponent(maBan)} />;
}
