import type { Metadata } from 'next';
import { CashFlowScreen } from '@/views/manager/cash-flow/CashFlowScreen';

export const metadata: Metadata = { title: 'Tiền vào / ra' };

// M06 · Tiền vào và tiền trả khách (QL03 dòng tiền, tổng từ QL02).
export default function CashFlowPage() {
  return <CashFlowScreen />;
}
