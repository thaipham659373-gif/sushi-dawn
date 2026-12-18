import type { Metadata } from 'next';
import { BankScreen } from '@/views/manager/bank/BankScreen';

export const metadata: Metadata = { title: 'Nhận chuyển khoản' };

// M22 · Cấu hình nhận chuyển khoản (QL25 xem, QL26 lưu).
export default function BankPage() {
  return <BankScreen />;
}
