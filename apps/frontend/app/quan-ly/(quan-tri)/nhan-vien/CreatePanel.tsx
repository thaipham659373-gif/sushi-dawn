'use client';

import { UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { PASSWORD_MIN } from '@/lib/password';
import { useManagerCommand } from '../use-manager-command';
import ui from '@/components/noi-bo/ui.module.css';
import styles from './employees.module.css';
import { PasswordField } from './PasswordField';

// M24New / M24Error · Tạo tài khoản nhân viên (QL28). Vai trò luôn là Nhân viên (server cố định).

const USERNAME = /^[a-z0-9_.-]{3,80}$/;

export type Created = { displayName: string; username: string; password: string };

export function CreatePanel({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (c: Created) => void;
}) {
  const { run, busy } = useManagerCommand();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');

  const name = displayName.trim();
  const user = username.trim().toLowerCase();
  const problems = [
    !name && 'nhập tên hiển thị',
    !USERNAME.test(user) && 'nhập tên đăng nhập hợp lệ',
    password.length < PASSWORD_MIN && `đặt mật khẩu từ ${PASSWORD_MIN} ký tự`,
  ].filter(Boolean) as string[];

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);
    setError('');
    if (problems.length || busy) return;
    const result = await run('create', 'POST', '/manager/employees', {
      username: user,
      displayName: name,
      initialPassword: password,
    });
    if (result.error !== undefined)
      return setError(
        result.status === 409 ? `Tên đăng nhập "${user}" đã có người dùng. Chọn tên khác.` : result.error,
      );
    onCreated({ displayName: name, username: user, password });
  };

  return (
    <form className={`${ui.box} ${styles.panel}`} onSubmit={submit} noValidate aria-busy={!!busy}>
      <div className={styles.panelHead}>
        <h2>Tạo tài khoản nhân viên</h2>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Đóng">
          <X size={18} />
        </button>
      </div>
      <p className={ui.boxText}>Mỗi người một tài khoản riêng, không dùng chung.</p>

      {tried && problems.length ? (
        <p className={ui.error} role="alert">
          Chưa tạo tài khoản: {problems.join(', ')}.
        </p>
      ) : null}

      <div className={styles.field}>
        <label htmlFor="emp-name">Tên hiển thị</label>
        <input
          id="emp-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={120}
          aria-invalid={(tried && !name) || undefined}
        />
        <small>Tên hiện trên lịch sử thao tác, ví dụ Nguyễn Thu Thảo</small>
      </div>

      <div className={styles.field}>
        <label htmlFor="emp-user">Tên đăng nhập</label>
        <input
          id="emp-user"
          value={username}
          onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          aria-invalid={(tried && !USERNAME.test(user)) || undefined}
        />
        <small className={tried && !USERNAME.test(user) ? styles.bad : undefined}>
          3–80 ký tự: chữ thường không dấu, số, dấu chấm, gạch dưới, gạch ngang. Ví dụ nv.thao
        </small>
      </div>

      <PasswordField
        id="emp-pass"
        label="Mật khẩu ban đầu"
        value={password}
        onChange={setPassword}
        showError={tried}
      />

      <div className={styles.rights}>
        <p>Vai trò: Nhân viên · quyền chuẩn</p>
        <ul>
          <li>Phục vụ tại quán: mở/đóng lượt, cấp máy, duyệt và giao món</li>
          <li>Thanh toán: thu / điều chỉnh / hoàn tiền theo quy tắc</li>
          <li>Chỉ đăng nhập được trong mạng quán</li>
        </ul>
      </div>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.buttons}>
        <button type="submit" className="btn" disabled={!!busy}>
          <UserPlus size={17} aria-hidden="true" />
          {busy ? 'Đang tạo…' : 'Tạo tài khoản'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={!!busy}>
          Hủy
        </button>
      </div>
    </form>
  );
}
