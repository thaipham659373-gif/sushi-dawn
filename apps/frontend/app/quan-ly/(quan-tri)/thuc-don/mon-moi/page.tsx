import type { Metadata } from 'next';
import { DishEditor } from '@/views/manager/menu/DishEditor';

export const metadata: Metadata = { title: 'Thêm món' };

// M15New · Thêm món mới (QL15, ảnh tùy chọn qua QL18).
export default function NewDishPage() {
  return <DishEditor />;
}
