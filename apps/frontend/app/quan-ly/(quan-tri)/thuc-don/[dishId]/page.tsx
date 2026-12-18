import type { Metadata } from 'next';
import { DishEditor } from '@/views/manager/menu/DishEditor';

export const metadata: Metadata = { title: 'Sửa món' };

// M15 / M17 · Sửa món, ảnh, lưu trữ / khôi phục (QL16, QL17, QL18, QL19).
export default async function EditDishPage({ params }: { params: Promise<{ dishId: string }> }) {
  const { dishId } = await params;
  return <DishEditor dishId={dishId} />;
}
