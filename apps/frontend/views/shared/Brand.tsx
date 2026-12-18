import styles from '@/views/shared/Brand.module.css';

export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path fill="#E8765B" d="M10 29a22 22 0 0 1 44 0Z" />
      <path
        fill="#183C32"
        fillRule="evenodd"
        d="M5 37c13-7 41-7 54 0-2 13-13 18-27 18S7 50 5 37ZM20 37.6q12-4 24 0v2.8q-12-4-24 0Z"
      />
    </svg>
  );
}

/** Thanh trên cùng: logo bên trái, phần `children` (nút, mã bàn) bên phải. */
export function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className={styles.bar}>
      <div className={styles.brand}>
        <LogoMark />
        <div className={styles.words}>
          <span className={styles.name}>Sushi Dawn</span>
          <span className={styles.tag}>SUSHI BUFFET</span>
        </div>
      </div>
      {children ? <div className={styles.right}>{children}</div> : null}
    </header>
  );
}

export function TableBadge({ code }: { code: string }) {
  return (
    <span className={styles.table} aria-label={`Bàn ${code}`}>
      {code}
    </span>
  );
}
