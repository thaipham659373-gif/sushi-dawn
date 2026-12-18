'use client';

import { loadPeriod, type Period, type Preset, savePeriod } from '@/models/manager/period';
import { useCallback, useState } from 'react';

/** Kỳ báo cáo của một màn, nhớ trong phiên trình duyệt để các màn báo cáo dùng chung. */
export function usePeriod(fallback: Preset = '7') {
  const [period, setPeriod] = useState<Period>(() => loadPeriod(fallback));
  const change = useCallback((p: Period) => {
    setPeriod(p);
    savePeriod(p);
  }, []);
  return [period, change] as const;
}
