import type { Metadata } from 'next';
import { OverviewScreen } from '@/views/manager/overview/OverviewScreen';

export const metadata: Metadata = { title: 'Tổng quan' };

// M03 · Tổng quan. Báo cáo kinh doanh làm ở đợt sau; hiện tại là trang đầu của app quản lý.
export default function ManagerHomePage() {
  return <OverviewScreen />;
}
