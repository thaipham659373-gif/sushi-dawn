import type { Metadata } from 'next';
import { PolicyEditor } from '@/views/manager/policies/PolicyEditor';

export const metadata: Metadata = { title: 'Phiên bản chính sách' };

// M19–M21 · Soạn bản nháp (QL23), ưu đãi ngày lễ, xem lại & công bố (QL24); bản đã công bố chỉ xem.
export default async function PolicyPage({ params }: { params: Promise<{ policyId: string }> }) {
  const { policyId } = await params;
  return <PolicyEditor policyId={policyId} />;
}
