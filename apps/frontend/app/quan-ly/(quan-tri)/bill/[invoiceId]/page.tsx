import type { Metadata } from 'next';
import { InvoiceDetailScreen } from '@/views/manager/invoices/InvoiceDetailScreen';

export const metadata: Metadata = { title: 'Chi tiết bill' };

// M08 / M09 / M12 · Chi tiết bill, giao dịch & chứng từ, lượt bàn (QL08, QL09, QL10). Chỉ xem.
export default async function InvoicePage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await params;
  return <InvoiceDetailScreen invoiceId={invoiceId} />;
}
