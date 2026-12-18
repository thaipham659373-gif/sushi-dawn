'use client';

import { clearTableData, readActiveVisit } from '@/controllers/guest/GuestProvider';
import { useEffect } from 'react';

/** Controller của EndedScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useEnded({ tableCode }: { tableCode: string }) {
  useEffect(() => {
    clearTableData(tableCode, readActiveVisit(tableCode));
  }, [tableCode]);
  return {};
}
