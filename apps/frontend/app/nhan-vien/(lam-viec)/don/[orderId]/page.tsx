import type { Metadata } from 'next';
import { OrderScreen } from '@/views/staff/order/OrderScreen';

export const metadata: Metadata = { title: 'Chi tiết đơn' };

// /nhan-vien/don/<id đơn> → duyệt đơn (S17–S19) hoặc phục vụ đơn (S20–S23) tùy trạng thái.
export default async function OrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <OrderScreen orderId={orderId} />;
}
