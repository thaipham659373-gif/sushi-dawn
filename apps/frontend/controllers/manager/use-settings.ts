'use client';

import {
  installState,
  isStandalone,
  onInstallChange,
  promptInstall,
} from '@/controllers/manager/install-prompt';
import { useManager } from '@/controllers/manager/ManagerProvider';
import { useEffect, useState } from 'react';

export type Env = { secure: boolean; standalone: boolean; ios: boolean };

/** Controller của SettingsScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useSettings() {
  const { account, expiresAt, logout, notify } = useManager();
  const [env, setEnv] = useState<Env | null>(null);
  const [install, setInstall] = useState(installState);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setEnv({
      secure: window.isSecureContext,
      standalone: isStandalone(),
      ios: /iphone|ipad|ipod/i.test(navigator.userAgent),
    });
    setInstall(installState());
    return onInstallChange(() => setInstall(installState()));
  }, []);
  const doInstall = async () => {
    setBusy(true);
    try {
      const ok = await promptInstall();
      if (ok) notify('Đã cài app. Mở "SD Quản lý" từ màn hình chính hoặc danh sách ứng dụng.');
    } finally {
      setBusy(false);
    }
  };
  const installed = env?.standalone || install.installed;
  return { account, expiresAt, logout, env, install, busy, doInstall, installed };
}
