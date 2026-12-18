import type { Metadata } from 'next';
import { OpenVisitScreen } from '@/views/staff/open-visit/OpenVisitScreen';

export const metadata: Metadata = { title: 'Mở lượt' };

// /nhan-vien/ban/<mã bàn>/mo-luot → S04 · Mở lượt.
export default async function OpenVisitPage({ params }: { params: Promise<{ maBan: string }> }) {
  const { maBan } = await params;
  return <OpenVisitScreen code={decodeURIComponent(maBan)} />;
}
