import type { Metadata } from 'next';
import { EmployeesScreen } from '@/views/manager/employees/EmployeesScreen';

export const metadata: Metadata = { title: 'Tài khoản nhân viên' };

// M23–M25 · Tài khoản nhân viên (QL27 danh sách, QL28 tạo, QL29 sửa tên / khóa / mở, QL30 đặt lại mật khẩu).
export default function EmployeesPage() {
  return <EmployeesScreen />;
}
