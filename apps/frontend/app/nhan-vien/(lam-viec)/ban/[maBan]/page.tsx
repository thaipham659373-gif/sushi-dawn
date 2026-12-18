import type { Metadata } from 'next';
import { TableScreen } from '@/views/staff/table/TableScreen';

export const metadata: Metadata = { title: 'Chi tiết bàn' };

// /nhan-vien/ban/<mã bàn> → S05 · Chi tiết bàn. Dùng mã bàn (B03) cho dễ đọc; mã được
// đổi sang id bàn từ danh sách NV01 trong StaffProvider.
export default async function TablePage({ params }: { params: Promise<{ maBan: string }> }) {
  const { maBan } = await params;
  return <TableScreen code={decodeURIComponent(maBan)} />;
}
