import type { Metadata } from 'next';
import { DeliveryScreen } from './DeliveryScreen';

export const metadata: Metadata = { title: 'Giao món' };

// /nhan-vien/giao-mon → các phần đã duyệt chưa giao của mọi bàn, ghi giao nhanh.
export default function DeliveryPage() {
  return <DeliveryScreen />;
}
