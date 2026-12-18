import type { Metadata } from 'next';
import { GuestsScreen } from '@/views/manager/guests/GuestsScreen';

export const metadata: Metadata = { title: 'Khách hàng' };

// M10 · Lượng khách theo ngày / tháng / năm (QL04).
export default function GuestsPage() {
  return <GuestsScreen />;
}
