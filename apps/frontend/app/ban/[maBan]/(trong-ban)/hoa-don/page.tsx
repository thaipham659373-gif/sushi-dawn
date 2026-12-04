import type { Metadata } from 'next';
import { BillScreen } from './BillScreen';

export const metadata: Metadata = { title: 'Hóa đơn' };

export default function BillPage() {
  return <BillScreen />;
}
