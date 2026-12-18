import type { Metadata } from 'next';
import { PoliciesScreen } from '@/views/manager/policies/PoliciesScreen';

export const metadata: Metadata = { title: 'Gói & chính sách' };

// M18 · Chính sách buffet: bản đang áp dụng + các phiên bản (QL20, QL21); tạo nháp mới (QL22).
export default async function PoliciesPage({
  searchParams,
}: {
  searchParams: Promise<{ 'cong-bo'?: string }>;
}) {
  const sp = await searchParams;
  const published = sp['cong-bo'];
  return <PoliciesScreen publishedId={typeof published === 'string' ? published : null} />;
}
