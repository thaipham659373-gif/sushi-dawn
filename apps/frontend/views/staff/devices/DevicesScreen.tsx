'use client';

import { PHONE, useDevices } from '@/controllers/staff/use-devices';
import { Info } from 'lucide-react';
import { clock } from '@/views/shared/format';
import { ReasonInput } from '@/views/staff/shared/ReasonInput';
import ui from '@/views/shared/ui.module.css';
import { NoVisit, TableHead, TableMissing } from '@/views/staff/table/TableHead';
import styles from '@/views/staff/devices/devices.module.css';

// Thiết bị của bàn (NV13). Khách quét QR cố định dán trên bàn, mỗi điện thoại tự nhập tên + SĐT,
// nên không có bước "cấp mã" như bản thiết kế cũ. Nhân viên được:
// - Sửa tên / SĐT khách nhập sai (NV49).
// - Thu hồi riêng một máy (NV16), máy khác vẫn dùng; máy bị thu hồi phải quét QR lại.
// Số máy không giới hạn theo số khách và không dùng để tính vé.

export function DevicesScreen({ code }: { code: string }) {
  const {
    tablesLoaded,
    run,
    busy,
    notify,
    table,
    visitId,
    devices,
    error,
    edit,
    setEdit,
    revoke,
    setRevoke,
    load,
    saveEdit,
    saveRevoke,
  } = useDevices({ code });
  if (!tablesLoaded || !table) return <TableMissing code={code} loading={!tablesLoaded} />;

  const active = (devices ?? []).filter((d) => !d.revokedAt);
  const revoked = (devices ?? []).filter((d) => d.revokedAt);
  const head = (
    <TableHead
      table={table}
      title={`Thiết bị của ${table.code}`}
      sub="Mỗi điện thoại vào bàn bằng QR dán trên bàn · Wi-Fi hoặc 4G/5G đều được"
    />
  );
  if (!table.visitId)
    return (
      <div className={ui.page}>
        {head}
        <NoVisit table={table} />
      </div>
    );

  return (
    <div className={ui.page}>
      {head}
      <p className={ui.note}>
        <Info size={17} aria-hidden="true" />
        QR trên bàn chỉ dẫn vào đúng bàn khi lượt đang mở. Khách mất cookie hay đổi trình duyệt thì quét lại
        QR, đồng hồ và số khách không đổi. Thu hồi chỉ khóa đúng máy đó.
      </p>
      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={styles.list} aria-busy={devices === null}>
        <div className={`${styles.row} ${styles.head}`} aria-hidden="true">
          <span>Khách</span>
          <span>Số điện thoại</span>
          <span>Vào lúc</span>
          <span>Truy cập gần nhất</span>
          <span>Đơn đã gửi</span>
          <span />
        </div>
        {devices === null ? (
          <p className={styles.empty}>Đang tải…</p>
        ) : active.length === 0 ? (
          <p className={styles.empty}>
            Chưa có máy nào vào bàn. Khách quét QR dán trên bàn để bắt đầu gọi món.
          </p>
        ) : (
          active.map((d) => (
            <div key={d.id} className={styles.item}>
              <div className={styles.row}>
                <span className={styles.name}>
                  {d.guestName ?? 'Khách'}
                  {d.infoEditedAt ? <small> · đã sửa {clock(d.infoEditedAt)}</small> : null}
                </span>
                <span className="num" data-label="Số điện thoại">
                  {d.phoneNumber ?? '—'}
                </span>
                <span className="num" data-label="Vào lúc">
                  {clock(d.joinedAt)}
                </span>
                <span className="num" data-label="Truy cập gần nhất">
                  {d.lastSeenAt ? clock(d.lastSeenAt) : '—'}
                </span>
                <span className="num" data-label="Đơn đã gửi">
                  {d.orderCount}
                </span>
                <span className={styles.actions}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setRevoke(null);
                      setEdit({
                        id: d.id,
                        guestName: d.guestName ?? '',
                        phoneNumber: d.phoneNumber ?? '',
                        showErrors: false,
                      });
                    }}
                  >
                    Sửa thông tin
                  </button>
                  <button
                    type="button"
                    className={`btn btn-ghost ${styles.danger}`}
                    onClick={() => {
                      setEdit(null);
                      setRevoke({ id: d.id, reason: '', showErrors: false });
                    }}
                  >
                    Thu hồi
                  </button>
                </span>
              </div>
              {edit?.id === d.id ? (
                <div className={styles.form}>
                  <div className={styles.fields}>
                    <label>
                      <span>Tên khách</span>
                      <input
                        value={edit.guestName}
                        maxLength={80}
                        onChange={(e) => setEdit({ ...edit, guestName: e.target.value })}
                        aria-invalid={(edit.showErrors && !edit.guestName.trim()) || undefined}
                      />
                    </label>
                    <label>
                      <span>Số điện thoại</span>
                      <input
                        value={edit.phoneNumber}
                        inputMode="tel"
                        maxLength={10}
                        onChange={(e) => setEdit({ ...edit, phoneNumber: e.target.value.replace(/\D/g, '') })}
                        aria-invalid={(edit.showErrors && !PHONE.test(edit.phoneNumber)) || undefined}
                      />
                    </label>
                  </div>
                  {edit.showErrors ? (
                    <p className={styles.error}>Cần tên và số điện thoại 10 số bắt đầu bằng 0.</p>
                  ) : null}
                  <div className={styles.buttons}>
                    <button type="button" className="btn" onClick={() => void saveEdit()} disabled={!!busy}>
                      Lưu
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>
                      Thôi
                    </button>
                  </div>
                </div>
              ) : null}
              {revoke?.id === d.id ? (
                <div className={`${styles.form} ${styles.revokeForm}`}>
                  <p className={styles.formTitle}>Thu hồi máy của {d.guestName ?? 'khách'}?</p>
                  <p className={ui.boxText}>
                    Máy này không xem hay gọi món được nữa; tải lại hay đổi mạng cũng không tự vào lại. Muốn
                    dùng tiếp thì khách quét QR trên bàn và nhập lại tên.
                  </p>
                  <ReasonInput
                    id={`revoke-${d.id}`}
                    value={revoke.reason}
                    onChange={(v) => setRevoke({ ...revoke, reason: v })}
                    presets={['Khách đổi máy', 'Máy lạ không phải khách bàn', 'Khách nhờ thoát']}
                    invalid={revoke.showErrors && !revoke.reason.trim()}
                  />
                  <div className={styles.buttons}>
                    <button
                      type="button"
                      className={`btn ${styles.dangerSolid}`}
                      onClick={() => void saveRevoke(d)}
                      disabled={!!busy}
                    >
                      Thu hồi máy này
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setRevoke(null)}>
                      Thôi
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ))
        )}
      </section>

      {revoked.length ? (
        <section className={`${ui.box} ${styles.revoked}`}>
          <h2>Máy đã thu hồi</h2>
          <ul>
            {revoked.map((d) => (
              <li key={d.id}>
                <span>{d.guestName ?? 'Khách'}</span>
                <span className="num">{d.phoneNumber ?? '—'}</span>
                <span className="num">Thu hồi {d.revokedAt ? clock(d.revokedAt) : ''}</span>
                <span className={styles.reason}>{d.revokeReason ?? ''}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
