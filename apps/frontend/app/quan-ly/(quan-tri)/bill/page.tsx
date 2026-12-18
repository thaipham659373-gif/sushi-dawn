import type { Metadata } from 'next';
import { InvoicesScreen } from '@/views/manager/invoices/InvoicesScreen';

export const metadata: Metadata = { title: 'Bill & giao dịch' };

// M07 · Bill & giao dịch: tra cứu bill theo mã, kỳ ngày kinh doanh, trạng thái (QL07). Chỉ xem.
export default function InvoicesPage() {
  return <InvoicesScreen />;
}
