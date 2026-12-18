import type { Metadata } from 'next';
import { TablesScreen } from '@/views/staff/tables/TablesScreen';

export const metadata: Metadata = { title: 'Bàn ăn' };

// /nhan-vien → S03 · Bàn ăn (trang đầu sau khi đăng nhập).
export default function StaffHomePage() {
  return <TablesScreen />;
}
