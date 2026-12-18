import type { Metadata } from 'next';
import { DeliveryScreen } from '@/views/staff/delivery/DeliveryScreen';

export const metadata: Metadata = { title: 'Giao món' };

// /nhan-vien/giao-mon → các phần đã duyệt chưa giao của mọi bàn, ghi giao nhanh.
export default function DeliveryPage() {
  return <DeliveryScreen />;
}
