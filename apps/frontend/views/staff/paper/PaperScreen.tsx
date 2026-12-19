'use client';

import { Kind, KINDS, localNow, usePaper } from '@/controllers/staff/use-paper';
import { Info } from 'lucide-react';
import { clock, vnd } from '@/views/shared/format';
import { digits } from '@/views/staff/bill/bill-utils';
import { ReasonInput, Stepper } from '@/views/staff/shared/ReasonInput';
import ui from '@/views/shared/ui.module.css';
import styles from '@/views/staff/paper/paper.module.css';

// Đối chiếu phiếu giấy (S40, S59). Khi mất Internet/máy chủ, quán ghi tay trên phiếu giấy; có mạng lại thì nhập
// từng nghiệp vụ ở đây với mã phiếu, thời điểm thực tế và lý do. Bấm Kiểm tra (NV45) để máy chủ báo trùng phiếu,
// sai thứ tự… rồi mới Ghi nhận (NV46). Mỗi mã phiếu chỉ dùng cho một nghiệp vụ; gửi lại cùng nội dung không ghi trùng.
// Nhập đơn món / giao món / hoàn tiền từ giấy: làm trực tiếp ở màn Đơn, Giao món, Bill khi đã có mạng.

export function PaperScreen() {
  const {
    busy,
    ref,
    setRef,
    kind,
    setKind,
    at,
    setAt,
    reason,
    setReason,
    tableCode,
    setTableCode,
    adults,
    setAdults,
    children,
    setChildren,
    pkg,
    setPkg,
    change,
    setChange,
    minutes,
    setMinutes,
    amount,
    setAmount,
    visit,
    invoice,
    check,
    error,
    showErrors,
    saved,
    table,
    choices,
    validate,
    commit,
    missing,
  } = usePaper();
  // Đổi nghiệp vụ / bàn thì kết quả kiểm tra cũ không còn đúng.
  // Cần vé đang dùng (nâng/gia hạn) hoặc bill đã chốt (thu tiền) của bàn đang chọn.
  return (
    <div className={ui.page}>
      <header className={`${ui.head} ${ui.headRow}`}>
        <div>
          <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
          <h1>Đối chiếu phiếu giấy</h1>
          <p className={ui.sub}>Nhập lại nghiệp vụ đã ghi tay lúc mất mạng, theo đúng thời điểm thực tế</p>
        </div>
      </header>
      <p className={ui.note}>
        <Info size={17} aria-hidden="true" />
        Mỗi phiếu giấy một mã (ví dụ GIAY-0012), mỗi mã chỉ dùng cho một nghiệp vụ. Nhập theo thứ tự đã xảy
        ra: mở lượt trước, rồi thêm khách, gia hạn, chốt bill, thu tiền, đóng lượt. Đơn món và giao món từ
        giấy thì nhập ở màn Đơn / Giao món khi có mạng.
      </p>

      <div className={styles.layout}>
        <section className={`${ui.box} ${styles.form}`}>
          <div className={styles.grid}>
            <label className={styles.field}>
              <span>Mã phiếu giấy</span>
              <input
                value={ref}
                onChange={(e) => setRef(e.target.value)}
                maxLength={80}
                placeholder="GIAY-0012"
                aria-invalid={(showErrors && !ref.trim()) || undefined}
              />
            </label>
            <label className={styles.field}>
              <span>Thời điểm trên phiếu</span>
              <input
                type="datetime-local"
                value={at}
                max={localNow()}
                onChange={(e) => setAt(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              <span>Nghiệp vụ</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                {KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>{kind === 'open_visit' ? 'Bàn trống' : 'Bàn đang có lượt'}</span>
              <select
                value={tableCode}
                onChange={(e) => setTableCode(e.target.value)}
                aria-invalid={(showErrors && !table) || undefined}
              >
                <option value="">Chọn bàn</option>
                {choices.map((t) => (
                  <option key={t.id} value={t.code}>
                    {t.code}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {kind === 'open_visit' || kind === 'add_guests' ? (
            <div className={styles.row}>
              <div className={styles.field}>
                <span>Người lớn</span>
                <Stepper value={adults} min={0} max={50} label="Người lớn" onChange={setAdults} />
              </div>
              <div className={styles.field}>
                <span>Trẻ em</span>
                <Stepper value={children} min={0} max={50} label="Trẻ em" onChange={setChildren} />
              </div>
              {kind === 'open_visit' ? (
                <div className={styles.field}>
                  <span>Gói</span>
                  <div className={ui.tabs}>
                    {([60, 90] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={pkg === m}
                        className={pkg === m ? ui.tabOn : ui.tab}
                        onClick={() => setPkg(m)}
                      >
                        {m} phút
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {kind === 'time_change' ? (
            <div className={styles.row}>
              <div className={ui.tabs}>
                <button
                  type="button"
                  aria-pressed={change === 'upgrade'}
                  className={change === 'upgrade' ? ui.tabOn : ui.tab}
                  onClick={() => setChange('upgrade')}
                >
                  Nâng 60 → 90
                </button>
                <button
                  type="button"
                  aria-pressed={change === 'extension'}
                  className={change === 'extension' ? ui.tabOn : ui.tab}
                  onClick={() => setChange('extension')}
                >
                  Gia hạn
                </button>
              </div>
              {change === 'extension' ? (
                <div className={ui.tabs}>
                  {([30, 60] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={minutes === m}
                      className={minutes === m ? ui.tabOn : ui.tab}
                      onClick={() => setMinutes(m)}
                    >
                      {m} phút
                    </button>
                  ))}
                </div>
              ) : null}
              <p className={styles.hint}>
                {visit
                  ? `Tính cho ${visit.tickets.filter((t) => !t.departedAt && !t.invalidatedAt).length} khách đang dùng.`
                  : table
                    ? 'Đang tải vé…'
                    : 'Chọn bàn trước.'}
              </p>
            </div>
          ) : null}

          {kind === 'record_payment' ? (
            <div className={styles.row}>
              <label className={styles.field}>
                <span>Tiền mặt khách đưa</span>
                <input
                  inputMode="numeric"
                  className="num"
                  value={digits(amount) ? digits(amount).toLocaleString('vi-VN') : ''}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
              <p className={styles.hint}>
                {!table
                  ? 'Chọn bàn đã chốt bill.'
                  : !invoice
                    ? 'Đang tải bill…'
                    : invoice.status !== 'checkout'
                      ? 'Bàn này chưa chốt bill (nhập phiếu Chốt bill trước).'
                      : `Bill còn thiếu ${vnd(invoice.remainingVnd ?? 0)}. Chuyển khoản từ giấy cần ảnh chứng từ: ghi ở trang Bill.`}
              </p>
            </div>
          ) : null}

          <ReasonInput
            id="paper-reason"
            label="Lý do đối chiếu"
            value={reason}
            onChange={setReason}
            presets={['Mất mạng, ghi trên giấy', 'Máy chủ gián đoạn']}
            invalid={showErrors && !reason.trim()}
          />

          {missing ? (
            <p className={styles.error}>
              Còn thiếu thông tin: mã phiếu, bàn, lý do hoặc số liệu của nghiệp vụ.
            </p>
          ) : null}
          {error ? <p className={ui.error}>{error}</p> : null}
          {check ? (
            check.canCommit ? (
              <p className={styles.okBox}>
                Kiểm tra xong: không thấy trùng phiếu hay sai thứ tự. Có thể ghi nhận.
              </p>
            ) : (
              <ul className={styles.issues}>
                {check.issues.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            )
          ) : null}

          <div className={styles.buttons}>
            <button type="button" className="btn btn-ghost" onClick={() => void validate()}>
              Kiểm tra
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void commit()}
              disabled={!!busy || !check?.canCommit}
            >
              Ghi nhận phiếu
            </button>
          </div>
        </section>

        <aside className={`${ui.box} ${styles.saved}`}>
          <h2>Đã ghi trong ca này</h2>
          {saved.length ? (
            <ul>
              {saved.map((s) => (
                <li key={s.ref}>
                  <strong>{s.ref}</strong>
                  <span>
                    {s.kind} · <span className="num">{clock(s.at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={ui.boxText}>Chưa ghi phiếu nào.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
