'use client';

import { useEffect, useRef, useState } from 'react';
export type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
};
export type TurnstileStatus = 'loading' | 'verified' | 'error' | 'expired';
export const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
export let loading: Promise<TurnstileApi> | null = null;

export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('turnstile'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** Controller của Turnstile: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useTurnstile({
  onToken,
  onStatus,
  resetKey,
}: {
  onToken: (token: string | null) => void;
  onStatus: (status: TurnstileStatus) => void;
  /** Đổi giá trị này (vd. tăng số) để lấy token mới. */
  resetKey: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const callbacks = useRef({ onToken, onStatus });
  callbacks.current = { onToken, onStatus };
  const [mount, setMount] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    callbacks.current.onStatus('loading');
    if (!siteKey) {
      callbacks.current.onStatus('error');
      return;
    }
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !box.current) return;
        widget.current = turnstile.render(box.current, {
          sitekey: siteKey,
          appearance: 'interaction-only',
          language: 'vi',
          theme: 'light',
          callback: (token: string) => {
            callbacks.current.onToken(token);
            callbacks.current.onStatus('verified');
          },
          'expired-callback': () => {
            callbacks.current.onToken(null);
            callbacks.current.onStatus('expired');
          },
          'error-callback': () => {
            callbacks.current.onToken(null);
            callbacks.current.onStatus('error');
          },
        });
      })
      .catch(() => !cancelled && callbacks.current.onStatus('error'));
    return () => {
      cancelled = true;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [mount]);
  useEffect(() => {
    if (resetKey === 0) return;
    if (!widget.current || !window.turnstile) {
      setMount((value) => value + 1);
      return;
    }
    callbacks.current.onToken(null);
    callbacks.current.onStatus('loading');
    window.turnstile.reset(widget.current);
  }, [resetKey]);
  return { box };
}
