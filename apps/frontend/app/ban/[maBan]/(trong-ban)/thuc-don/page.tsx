import type { Metadata } from 'next';
import { MenuScreen } from '@/views/guest/menu/MenuScreen';

export const metadata: Metadata = { title: 'Thực đơn' };

export default function MenuPage() {
  return <MenuScreen />;
}
