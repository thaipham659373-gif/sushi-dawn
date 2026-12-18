import type { Metadata } from 'next';
import { EntryScreen } from '@/views/guest/entry/EntryScreen';

export const metadata: Metadata = { title: 'Vào bàn' };

// Link trên QR dán ở bàn: /ban/<mã bàn>?k=<khóa bàn>. Trang server chỉ đọc tham số
// rồi giao cho EntryScreen (chạy trên trình duyệt) xử lý.
export default async function EntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ maBan: string }>;
  searchParams: Promise<{ k?: string | string[] }>;
}) {
  const { maBan } = await params;
  const { k } = await searchParams;
  return <EntryScreen tableCode={decodeURIComponent(maBan)} tableKey={typeof k === 'string' ? k : ''} />;
}
