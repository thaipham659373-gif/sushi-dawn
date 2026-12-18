import type { Metadata } from 'next';
import { PrintQueueScreen } from '@/views/staff/print-queue/PrintQueueScreen';

export const metadata: Metadata = { title: 'Hàng đợi in' };

// /nhan-vien/hang-doi-in → S36–S38, S58: phiếu bếp / phiếu tạm tính / bill đang chờ in, kiểm tra giấy, in lại.
export default function PrintQueuePage() {
  return <PrintQueueScreen />;
}
