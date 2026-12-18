import type { Metadata } from 'next';
import { TablesScreen } from '@/views/manager/tables/TablesScreen';

export const metadata: Metadata = { title: 'Bàn & mã QR' };

// Bàn & mã QR cố định dán trên bàn (QL32 danh sách bàn, QL31 link QR của từng bàn).
export default function TablesPage() {
  return <TablesScreen />;
}
