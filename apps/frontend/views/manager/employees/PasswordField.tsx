'use client';

import { PASSWORD_MIN, randomPassword } from '@/models/password';
import styles from '@/views/manager/employees/employees.module.css';
import { Eye, EyeOff, Wand2 } from 'lucide-react';
import { useState } from 'react';

// Ô mật khẩu cho quản lý đặt cho nhân viên: hiện/ẩn và nút tạo ngẫu nhiên (≥ 12 ký tự).
export function PasswordField({
  id,
  label,
  value,
  onChange,
  showError,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  showError: boolean;
}) {
  const [show, setShow] = useState(false);
  const tooShort = value.length < PASSWORD_MIN;
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.passRow}>
        <div className={styles.passWrap}>
          <input
            id={id}
            type={show ? 'text' : 'password'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="new-password"
            spellCheck={false}
            maxLength={256}
            aria-invalid={(showError && tooShort) || undefined}
          />
          <button
            type="button"
            className={styles.eye}
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            aria-pressed={show}
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            onChange(randomPassword());
            setShow(true);
          }}
        >
          <Wand2 size={17} aria-hidden="true" />
          Tạo ngẫu nhiên
        </button>
      </div>
      <small className={showError && tooShort ? styles.bad : undefined}>
        {showError && tooShort
          ? `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`
          : `Ít nhất ${PASSWORD_MIN} ký tự. Đưa trực tiếp cho nhân viên, không gửi qua nhóm chat chung.`}
      </small>
    </div>
  );
}
