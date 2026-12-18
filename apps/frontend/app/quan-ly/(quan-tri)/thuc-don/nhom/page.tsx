import type { Metadata } from 'next';
import { GroupsScreen } from '@/views/manager/menu-groups/GroupsScreen';

export const metadata: Metadata = { title: 'Nhóm món' };

// M16 · Quản lý nhóm món (QL11 xem, QL12 thêm, QL13 sửa / lưu trữ / khôi phục).
export default function GroupsPage() {
  return <GroupsScreen />;
}
