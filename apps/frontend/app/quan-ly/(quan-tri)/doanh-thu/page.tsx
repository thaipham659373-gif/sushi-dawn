import type { Metadata } from 'next';
import { RevenueScreen } from '@/views/manager/revenue/RevenueScreen';

export const metadata: Metadata = { title: 'Doanh thu' };

// M04 / M05 · Báo cáo doanh thu theo ngày / tháng / năm (QL02; hoàn giảm giá lấy từ QL03).
export default function RevenuePage() {
  return <RevenueScreen />;
}
