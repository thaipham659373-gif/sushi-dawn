import type { Metadata } from 'next';
import { PaperScreen } from '@/views/staff/paper/PaperScreen';

export const metadata: Metadata = { title: 'Đối chiếu giấy' };

// /nhan-vien/doi-chieu → S40/S59: nhập lại nghiệp vụ ghi trên giấy khi mất mạng (NV45 kiểm tra, NV46 ghi nhận).
export default function PaperPage() {
  return <PaperScreen />;
}
