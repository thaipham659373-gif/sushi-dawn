'use client';

import styles from '@/views/staff/shared/reason.module.css';

// Ô lý do có sẵn vài lý do hay dùng: bấm để điền, vẫn sửa tay được. Dùng cho loại phần,
// từ chối/hủy đơn, sửa lượng giao…

export function ReasonInput({
  id,
  label = 'Lý do',
  value,
  onChange,
  presets = [],
  invalid = false,
  placeholder,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  presets?: string[];
  invalid?: boolean;
  placeholder?: string;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={300}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        className={invalid ? styles.invalid : undefined}
      />
      {presets.length ? (
        <div className={styles.presets}>
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              className={value === preset ? styles.presetOn : styles.preset}
              onClick={() => onChange(preset)}
            >
              {preset}
            </button>
          ))}
        </div>
      ) : null}
      {invalid ? <p className={styles.error}>Cần nhập lý do trước khi lưu.</p> : null}
    </div>
  );
}

/** Ô chọn số phần có nút − / +. */
export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
}) {
  const set = (n: number) => onChange(Math.max(min, Math.min(max, Number.isFinite(n) ? Math.trunc(n) : min)));
  return (
    <div className={styles.stepper}>
      <button
        type="button"
        onClick={() => set(value - 1)}
        disabled={value <= min}
        aria-label={`Bớt 1 · ${label}`}
      >
        −
      </button>
      <input
        className="num"
        inputMode="numeric"
        value={value}
        aria-label={label}
        onChange={(e) => set(Number(e.target.value.replace(/\D/g, '') || 0))}
        onFocus={(e) => e.target.select()}
      />
      <button
        type="button"
        onClick={() => set(value + 1)}
        disabled={value >= max}
        aria-label={`Thêm 1 · ${label}`}
      >
        +
      </button>
    </div>
  );
}
