import type { Metadata } from 'next';
import { BillScreen } from '@/views/guest/bill/BillScreen';

export const metadata: Metadata = { title: 'Hóa đơn' };

export default function BillPage() {
  return <BillScreen />;
}
