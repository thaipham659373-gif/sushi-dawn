import type { Metadata } from 'next';
import { PaymentsScreen } from '@/views/staff/payments/PaymentsScreen';

export const metadata: Metadata = { title: 'Thanh toán' };

// /nhan-vien/thanh-toan → yêu cầu thanh toán (NV29–30), bàn chờ thu tiền, bàn đã thu đủ chờ khách rời.
export default function PaymentsPage() {
  return <PaymentsScreen />;
}
