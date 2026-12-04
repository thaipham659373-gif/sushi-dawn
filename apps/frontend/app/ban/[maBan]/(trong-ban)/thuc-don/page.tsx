import type { Metadata } from 'next';
import { MenuScreen } from './MenuScreen';

export const metadata: Metadata = { title: 'Thực đơn' };

export default function MenuPage() {
  return <MenuScreen />;
}
