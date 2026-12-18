import type { Metadata } from 'next';
import { SettingsScreen } from '@/views/manager/settings/SettingsScreen';

export const metadata: Metadata = { title: 'Cài app & tài khoản' };

// M26 · Cài app quản lý lên điện thoại / máy tính và xem tài khoản đang đăng nhập.
export default function SettingsPage() {
  return <SettingsScreen />;
}
