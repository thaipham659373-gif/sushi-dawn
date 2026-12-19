'use client';

import { ImageOff, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import styles from '@/views/manager/menu/menu.module.css';

/** Ảnh món hoặc khung trung tính khi chưa có ảnh / ảnh lỗi. Ảnh không quyết định Còn/Hết. */
export function DishThumb({ src, alt, size = 84 }: { src: string | null; alt: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed)
    return (
      <span
        className={styles.thumbEmpty}
        style={{ width: size, height: size }}
        title={failed ? 'Không tải được ảnh' : 'Chưa có ảnh'}
      >
        {failed ? (
          <ImageOff size={size / 3.5} aria-hidden="true" />
        ) : (
          <UtensilsCrossed size={size / 3.5} aria-hidden="true" />
        )}
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={styles.thumb}
      src={src}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
