'use client';

import { OTHER, useBank } from '@/controllers/manager/use-bank';
import { BANKS, holderName, sampleQr } from '@/models/banks';
import styles from '@/views/manager/bank/bank.module.css';
import { clock } from '@/views/shared/format';
import ui from '@/views/shared/ui.module.css';
import { Info, Pencil, QrCode, ShieldCheck } from 'lucide-react';

// M22 · Cấu hình nhận chuyển khoản.
// - QL25 GET /manager/bank-account → { bankAccount, etag }.
// - QL26 PUT cùng đường dẫn: lần đầu gửi If-None-Match: *, đổi tài khoản gửi If-Match: <etag>.
//   Server giữ một tài khoản đang dùng; tài khoản cũ chuyển sang ngừng dùng.
// - Bill chốt sau khi lưu mới mang tài khoản này (snapshot lúc chốt) để in QR trên phiếu tạm tính.
// Số tài khoản là dữ liệu thật quán tự nhập; trang không điền sẵn số mẫu.
const dayFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});
/** 24/11/2026 20:53 theo giờ Việt Nam. */
const dateTime = (iso: string) => `${dayFormat.format(new Date(iso))} ${clock(iso)}`;
/** "0123456789" → "0123 4567 89" cho dễ đối chiếu. */
const grouped = (n: string) => n.replace(/(\d{4})(?=\d)/g, '$1 ');

export function BankScreen() {
  const {
    config,
    loadError,
    setEditing,
    form,
    confirmed,
    setConfirmed,
    saving,
    error,
    qrFailed,
    setQrFailed,
    load,
    bank,
    showForm,
    startEdit,
    set,
    known,
    bankName,
    bankBin,
    holder,
    problems,
    firstProblem,
    unchanged,
    blockedReason,
    save,
  } = useBank();
  // Giá trị sẽ gửi đi + lỗi từng ô (chỉ hiện khi ô đã có chữ, để form mới không đỏ lòm).
  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>CÀI ĐẶT</p>
        <div className={ui.headRow}>
          <div>
            <h1>Cấu hình nhận chuyển khoản</h1>
            <p className={ui.sub}>Tài khoản của quán dùng để in QR trên phiếu tạm tính</p>
          </div>
          {config ? (
            bank ? (
              <span className={`${ui.chip} ${ui.green}`}>
                <i aria-hidden="true" />
                Đang dùng
              </span>
            ) : (
              <span className={`${ui.chip} ${ui.amber}`}>
                <i aria-hidden="true" />
                Chưa cấu hình
              </span>
            )
          ) : null}
        </div>
      </header>

      {loadError ? (
        <div className={ui.error} role="alert">
          {loadError}{' '}
          <button type="button" className={styles.linkButton} onClick={() => void load()}>
            Thử lại
          </button>
        </div>
      ) : null}
      {!config && !loadError ? <p className={ui.boxText}>Đang tải…</p> : null}

      {config ? (
        <div className={styles.columns}>
          <div className={styles.mainCol}>
            {!bank ? (
              <p className={`${ui.note} ${styles.warn}`}>
                <Info size={18} aria-hidden="true" />
                Chưa có tài khoản nhận tiền. Nhân viên chưa thu chuyển khoản được và phiếu tạm tính chưa có
                QR.
              </p>
            ) : null}

            {bank && !showForm ? (
              <section className={ui.box}>
                <h2>Tài khoản đang dùng</h2>
                <dl className={styles.rows}>
                  <div>
                    <dt>Ngân hàng</dt>
                    <dd>
                      {bank.bankName} <small>· BIN {bank.bankBin}</small>
                    </dd>
                  </div>
                  <div>
                    <dt>Số tài khoản</dt>
                    <dd className="num">{grouped(bank.accountNumber)}</dd>
                  </div>
                  <div>
                    <dt>Chủ tài khoản</dt>
                    <dd>{bank.accountHolder}</dd>
                  </div>
                  <div>
                    <dt>Thêm lúc</dt>
                    <dd>{dateTime(bank.createdAt)}</dd>
                  </div>
                </dl>
                <button type="button" className="btn btn-ghost" onClick={startEdit}>
                  <Pencil size={17} aria-hidden="true" />
                  Đổi tài khoản nhận
                </button>
              </section>
            ) : null}

            {showForm ? (
              <form className={ui.box} onSubmit={save} noValidate aria-busy={saving}>
                <h2>{bank ? 'Đổi tài khoản nhận' : 'Thêm tài khoản nhận'}</h2>
                <p className={`${ui.boxText} ${styles.lead}`}>
                  Nhập đúng như trên app ngân hàng của quán. Lưu xong, mọi bill chốt sau đó dùng tài khoản
                  này.
                </p>

                <label className={styles.field}>
                  Ngân hàng
                  <select
                    value={form.choice}
                    onChange={(e) => set({ choice: e.target.value })}
                    aria-invalid={!!problems.choice && !!form.accountNumber}
                  >
                    <option value="">Chọn ngân hàng…</option>
                    {BANKS.map((b) => (
                      <option key={b.bin} value={b.bin}>
                        {b.name}
                      </option>
                    ))}
                    <option value={OTHER}>Ngân hàng khác (tự nhập mã BIN)</option>
                  </select>
                  <small>
                    {known ? `Mã BIN ${known.bin}` : 'Mã BIN dùng để tạo QR VietQR đúng ngân hàng'}
                  </small>
                </label>

                {form.choice === OTHER ? (
                  <div className={styles.pair}>
                    <label className={styles.field}>
                      Tên ngân hàng
                      <input
                        value={form.otherName}
                        onChange={(e) => set({ otherName: e.target.value })}
                        maxLength={120}
                        aria-invalid={!!problems.otherName && !!form.otherName}
                      />
                    </label>
                    <label className={styles.field}>
                      Mã BIN (6 số)
                      <input
                        value={form.otherBin}
                        onChange={(e) => set({ otherBin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                        inputMode="numeric"
                        aria-invalid={!!problems.otherBin && !!form.otherBin}
                      />
                      <small>Tra trên trang VietQR hoặc hỏi ngân hàng</small>
                    </label>
                  </div>
                ) : null}

                <label className={styles.field}>
                  Số tài khoản
                  <input
                    className="num"
                    value={form.accountNumber}
                    onChange={(e) => set({ accountNumber: e.target.value.replace(/\D/g, '').slice(0, 19) })}
                    inputMode="numeric"
                    autoComplete="off"
                    aria-invalid={!!problems.accountNumber && !!form.accountNumber}
                  />
                  <small>
                    {form.accountNumber && problems.accountNumber
                      ? problems.accountNumber
                      : 'Chỉ chữ số, 6–19 số, không có khoảng trắng'}
                  </small>
                </label>

                <label className={styles.field}>
                  Tên chủ tài khoản
                  <input
                    value={form.holder}
                    onChange={(e) => set({ holder: e.target.value })}
                    onBlur={() => form.holder && set({ holder: holderName(form.holder) })}
                    autoComplete="off"
                    maxLength={120}
                    aria-invalid={!!problems.holder && !!form.holder}
                  />
                  <small>Viết hoa không dấu như trên app ngân hàng, ví dụ NGUYEN VAN A</small>
                </label>

                {!firstProblem && !unchanged ? (
                  <div className={styles.review}>
                    <p>Kiểm tra lại trước khi lưu</p>
                    <dl className={styles.rows}>
                      <div>
                        <dt>Ngân hàng</dt>
                        <dd>
                          {bankName} <small>· BIN {bankBin}</small>
                        </dd>
                      </div>
                      <div>
                        <dt>Số tài khoản</dt>
                        <dd className="num">{grouped(form.accountNumber)}</dd>
                      </div>
                      <div>
                        <dt>Chủ tài khoản</dt>
                        <dd>{holder}</dd>
                      </div>
                    </dl>
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(e) => setConfirmed(e.target.checked)}
                      />
                      Tôi đã đối chiếu ngân hàng, số tài khoản và tên chủ tài khoản với app ngân hàng của
                      quán.
                    </label>
                  </div>
                ) : null}

                {error ? (
                  <p className={ui.error} role="alert">
                    {error}
                  </p>
                ) : null}

                <div className={styles.buttons}>
                  <button type="submit" className="btn" disabled={saving || !!blockedReason}>
                    {saving ? 'Đang lưu…' : 'Lưu tài khoản nhận'}
                  </button>
                  {bank ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setEditing(false)}
                      disabled={saving}
                    >
                      Hủy
                    </button>
                  ) : null}
                </div>
                {blockedReason && !saving ? <p className={styles.hint}>{blockedReason}</p> : null}
              </form>
            ) : null}
          </div>

          <aside className={styles.side}>
            {bank && !showForm ? (
              <section className={ui.box}>
                <h2 className={styles.withIcon}>
                  <QrCode size={19} aria-hidden="true" />
                  Quét thử QR
                </h2>
                <div className={styles.qr}>
                  {qrFailed ? (
                    <p>Không tải được ảnh QR. Ảnh tạo từ VietQR nên máy cần có Internet.</p>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sampleQr(bank.bankBin, bank.accountNumber, bank.accountHolder)}
                      alt={`QR chuyển khoản ${bank.bankName} ${bank.accountNumber}`}
                      width={220}
                      height={220}
                      onError={() => setQrFailed(true)}
                    />
                  )}
                </div>
                <p className={ui.boxText}>
                  Mở app ngân hàng bất kỳ → Quét QR. App sẽ hiện tên chủ tài khoản do ngân hàng trả về: trùng
                  với tên ở đây là đúng. Không cần chuyển tiền.
                </p>
              </section>
            ) : null}

            <section className={ui.box}>
              <h2 className={styles.withIcon}>
                <ShieldCheck size={19} aria-hidden="true" />
                QR theo bill
              </h2>
              <ul className={styles.notes}>
                <li>Phiếu tạm tính in QR gồm tài khoản quán, số tiền còn cần thu và mã bill.</li>
                <li>
                  QR chỉ có trên phiếu giấy nhân viên mang ra bàn. Web khách không thấy QR hay số tài khoản.
                </li>
                <li>
                  Không kết nối app ngân hàng: nhân viên tự kiểm tra tiền đã vào tài khoản rồi mới xác nhận.
                </li>
                <li>
                  Bill chốt trước khi lưu vẫn giữ thông tin lúc chốt. Muốn bàn đó có QR: hủy chốt (khi chưa
                  thu khoản nào) rồi chốt lại.
                </li>
              </ul>
            </section>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
