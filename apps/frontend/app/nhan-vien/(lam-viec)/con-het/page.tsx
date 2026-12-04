import type { Metadata } from 'next';
import { AvailabilityScreen } from './AvailabilityScreen';

export const metadata: Metadata = { title: 'Còn / hết món' };

// /nhan-vien/con-het → S24 · Tình trạng còn / hết món.
export default function AvailabilityPage() {
  return <AvailabilityScreen />;
}
