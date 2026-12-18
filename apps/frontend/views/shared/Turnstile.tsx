'use client';

import { TurnstileApi, TurnstileStatus, useTurnstile } from '@/controllers/shared/use-turnstile';

// Cloudflare Turnstile ở chế độ "interaction-only": thường chạy ngầm, chỉ hiện ô tích
// khi Cloudflare cần khách bấm. Giao diện tự hiện trạng thái qua `onStatus`.
// Token chỉ dùng được MỘT lần: sau mỗi lần gửi KH01 (thành công hay lỗi) phải reset.

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function Turnstile({
  onToken,
  onStatus,
  resetKey,
}: {
  onToken: (token: string | null) => void;
  onStatus: (status: TurnstileStatus) => void;
  /** Đổi giá trị này (vd. tăng số) để lấy token mới. */
  resetKey: number;
}) {
  const { box } = useTurnstile({ onToken, onStatus, resetKey });
  // Tăng khi cần dựng lại widget từ đầu (vd. lần đầu tải script bị lỗi mạng).
  return <div ref={box} />;
}
