import type { Metadata } from 'next';
import { OrdersScreen } from '@/views/guest/orders/OrdersScreen';

export const metadata: Metadata = { title: 'Đơn đã gọi' };

export default function OrdersPage() {
  return <OrdersScreen />;
}
