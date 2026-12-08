'use client';

import { KeyRound, Lock, LockOpen, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Employee } from '@/lib/manager-types';
import { PASSWORD_MIN } from '@/lib/password';
import { useManagerCommand } from '../use-manager-command';
import ui from '@/components/noi-bo/ui.module.css';
import { CopyButton } from '../CopyButton';
import styles from './employees.module.css';
import { PasswordField } from './PasswordField';

// M24 / M25 · Quản trị một tài khoản nhân viên:
// - Sửa tên hiển thị, khóa / mở (QL29, cần If-Match = etag lần đọc gần nhất).
// - Đặt lại mật khẩu (QL30): server thu hồi mọi phiên cũ, nhân viên phải đăng nhập lại.
// Khóa cũng đăng xuất nhân viên ngay; lịch sử thao tác giữ nguyên.

type Notice = { tone: 'ok' | 'error'; text: string; password?: string };

export function ManagePanel({
  employee,
  onClose,
  refresh,
}: {
  employee: Employee;
  onClose: () => void;
  /** Tải lại danh sách + bản mới nhất của tài khoản này (etag mới). */
  refresh: () => Promise<void>;
}) {
  const { run, busy } = useManagerCommand();
  const [name, setName] = useState(employee.displayName);
  const [password, setPassword] = useState('');
  const [triedPassword, setTriedPassword] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  // Đổi sang tài khoản khác thì làm mới form.
  useEffect(() => {
    setName(employee.displayName);
    setPassword('');
    setTriedPassword(false);
    setConfirming(false);
    setNotice(null);
  }, [employee.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = async (body: { displayName?: string; active?: boolean }, done: string) => {
    const result = await run('patch', 'PATCH', `/manager/employees/${employee.id}`, body, {
      'If-Match': employee.etag,
    });
    if (result.error !== undefined) {
      if (result.status === 412 || result.status === 428) {
        await refresh();
        return setNotice({
          tone: 'error',
          text: 'Tài khoản vừa được đổi ở nơi khác. Đã tải lại bản mới nhất, kiểm tra rồi làm lại.',
        });
      }
      return setNotice({ tone: 'error', text: result.error });
    }
    setConfirming(false);
    setNotice({ tone: 'ok', text: done });
    await refresh();
  };

  const rename = (event: React.FormEvent) => {
    event.preventDefault();
    const value = name.trim();
    if (!value || value === employee.displayName || busy) return;
    void patch({ displayName: value }, `Đã đổi tên hiển thị thành "${value}".`);
  };

  const reset = async (event: React.FormEvent) => {
    event.preventDefault();
    setTriedPassword(true);
    if (password.length < PASSWORD_MIN || busy) return;
    const result = await run('reset', 'POST', `/manager/employees/${employee.id}/reset-credentials`, {
      newPassword: password,
    });
    if (result.error !== undefined) return setNotice({ tone: 'error', text: result.error });
    setNotice({
      tone: 'ok',
      text: `Đã đặt lại mật khẩu. ${employee.displayName} bị đăng xuất khỏi mọi máy và đăng nhập lại bằng mật khẩu mới:`,
      password,
    });
    setPassword('');
    setTriedPassword(false);
    await refresh();
  };

  return (
    <section className={`${ui.box} ${styles.panel}`} aria-label={`Tài khoản ${employee.displayName}`}>
      <div className={styles.panelHead}>
        <div className={styles.who}>
          <h2>{employee.displayName}</h2>
          <p>
            {employee.username} · Nhân viên{' '}
            <span className={`${ui.chip} ${employee.active ? ui.green : ui.amber}`}>
              <i aria-hidden="true" />
              {employee.active ? 'Hoạt động' : 'Đã khóa'}
            </span>
          </p>
        </div>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Đóng">
          <X size={18} />
        </button>
      </div>

      {notice ? (
        <div
          className={notice.tone === 'ok' ? styles.ok : ui.error}
          role={notice.tone === 'ok' ? 'status' : 'alert'}
        >
          {notice.text}
          {notice.password ? (
            <span className={styles.secret}>
              <code className="num">{notice.password}</code>
              <CopyButton text={notice.password} />
            </span>
          ) : null}
        </div>
      ) : null}

      <form className={styles.section} onSubmit={rename}>
        <h3>Thông tin</h3>
        <div className={styles.field}>
          <label htmlFor="emp-edit-name">Tên hiển thị</label>
          <input
            id="emp-edit-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            aria-invalid={!name.trim() || undefined}
          />
          <small>Tên đăng nhập {employee.username} không đổi được.</small>
        </div>
        <button
          type="submit"
          className="btn btn-ghost"
          disabled={!!busy || !name.trim() || name.trim() === employee.displayName}
        >
          <Save size={17} aria-hidden="true" />
          Lưu tên
        </button>
      </form>

      <form className={styles.section} onSubmit={reset} noValidate>
        <h3>Đặt lại mật khẩu</h3>
        <p className={ui.boxText}>Dùng khi nhân viên quên mật khẩu. Nhân viên bị đăng xuất khỏi mọi máy.</p>
        <PasswordField
          id="emp-reset-pass"
          label="Mật khẩu mới"
          value={password}
          onChange={setPassword}
          showError={triedPassword}
        />
        <button type="submit" className="btn btn-ghost" disabled={!!busy}>
          <KeyRound size={17} aria-hidden="true" />
          {busy === 'reset' ? 'Đang đặt lại…' : 'Đặt lại mật khẩu'}
        </button>
      </form>

      <div className={styles.section}>
        <h3>{employee.active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}</h3>
        {!confirming ? (
          <>
            <p className={ui.boxText}>
              {employee.active
                ? 'Khi nghỉ việc hoặc nghi lộ mật khẩu. Lịch sử thao tác và giao dịch đã ghi vẫn giữ nguyên.'
                : 'Cho nhân viên đăng nhập lại với vai trò Nhân viên, bằng mật khẩu hiện có.'}
            </p>
            <button
              type="button"
              className={`btn btn-ghost ${employee.active ? styles.dangerGhost : ''}`}
              onClick={() => setConfirming(true)}
              disabled={!!busy}
            >
              {employee.active ? (
                <Lock size={17} aria-hidden="true" />
              ) : (
                <LockOpen size={17} aria-hidden="true" />
              )}
              {employee.active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
            </button>
          </>
        ) : (
          <div className={employee.active ? styles.confirmDanger : styles.confirm}>
            <p>
              {employee.active
                ? `Khóa ${employee.displayName}? Nhân viên bị đăng xuất ngay và không đăng nhập được nữa cho tới khi mở khóa.`
                : `Mở khóa ${employee.displayName}? Nhân viên đăng nhập lại được bằng mật khẩu hiện có.`}
            </p>
            <div className={styles.buttons}>
              <button
                type="button"
                className={`btn ${employee.active ? styles.dangerBtn : ''}`}
                onClick={() =>
                  void patch(
                    { active: !employee.active },
                    employee.active
                      ? `Đã khóa tài khoản ${employee.displayName}.`
                      : `Đã mở khóa tài khoản ${employee.displayName}.`,
                  )
                }
                disabled={!!busy}
              >
                {busy === 'patch' ? 'Đang lưu…' : employee.active ? 'Xác nhận khóa' : 'Xác nhận mở khóa'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setConfirming(false)}
                disabled={!!busy}
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
