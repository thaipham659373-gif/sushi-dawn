'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** Controller của ManagerShell: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useManagerShell() {
  const pathname = usePathname();
  const { account, logout } = useManager();
  const isActive = (href: string) =>
    href === '/quan-ly' ? pathname === '/quan-ly' : pathname.startsWith(href);
  const short = initials(account.displayName) || 'QL';
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return { account, logout, isActive, short, offline };
}
