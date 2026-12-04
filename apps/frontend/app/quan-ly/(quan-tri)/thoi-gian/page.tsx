import type { Metadata } from 'next';
import { TimesScreen } from './TimesScreen';

export const metadata: Metadata = { title: 'Thời gian phục vụ' };

// M11 · Thời gian dùng bàn (QL05) và M13 · thời gian chờ món (QL06).
export default function TimesPage() {
  return <TimesScreen />;
}
