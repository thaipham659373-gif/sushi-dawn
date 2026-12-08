'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import ui from '@/components/noi-bo/ui.module.css';

/** Nút sao chép nhỏ. Trình duyệt không cho sao chép (trang http không phải localhost) thì báo chọn tay. */
export function CopyButton({ text, label = 'Sao chép' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 2500);
  };
  return (
    <button type="button" className={ui.copy} onClick={() => void copy()}>
      {state === 'done' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      {state === 'done' ? 'Đã chép' : state === 'failed' ? 'Hãy chọn và chép tay' : label}
    </button>
  );
}
