import type { Metadata } from 'next';
import { MenuScreen } from '@/views/manager/menu/MenuScreen';

export const metadata: Metadata = { title: 'Thực đơn' };

// M14 · Thực đơn buffet (QL14 món, QL11 nhóm; lưu trữ / khôi phục món qua QL17).
export default async function MenuPage({ searchParams }: { searchParams: Promise<{ luu?: string }> }) {
  const { luu } = await searchParams;
  return <MenuScreen savedId={typeof luu === 'string' ? luu : null} />;
}
