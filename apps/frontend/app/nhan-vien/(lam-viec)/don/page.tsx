import type { Metadata } from 'next';
import { OrdersScreen } from '@/views/staff/orders/OrdersScreen';

export const metadata: Metadata = { title: 'Đơn gọi món' };

// /nhan-vien/don → S16 · Đơn gọi món. `?ban=B03` để chỉ xem đơn của một bàn.
export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ ban?: string | string[] }>;
}) {
  const { ban } = await searchParams;
  return <OrdersScreen initialTable={typeof ban === 'string' && ban ? ban : null} />;
}
