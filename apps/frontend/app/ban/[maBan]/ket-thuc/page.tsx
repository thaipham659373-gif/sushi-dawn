import type { Metadata } from 'next';
import { EndedScreen } from '@/views/guest/ended/EndedScreen';

export const metadata: Metadata = { title: 'Đã kết thúc' };

export default async function EndedPage({ params }: { params: Promise<{ maBan: string }> }) {
  const { maBan } = await params;
  return <EndedScreen tableCode={decodeURIComponent(maBan)} />;
}
