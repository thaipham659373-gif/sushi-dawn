'use client';

import {
  Mode,
  useAddGuests,
  useDepart,
  useFix,
  useGuestTime,
  useTimeChangeForm,
} from '@/controllers/staff/use-guest-time';
import type { StaffTable, Ticket, VisitDetail } from '@/models/types/staff';
import { clock, minutesLeft, vnd } from '@/views/shared/format';
import ui from '@/views/shared/ui.module.css';
import styles from '@/views/staff/guest-time/guest-time.module.css';
import { ReasonInput, Stepper } from '@/views/staff/shared/ReasonInput';
import { NoVisit, TableHead, TableMissing } from '@/views/staff/table/TableHead';
import { Info } from 'lucide-react';

// Khách & thời gian của một lượt (S09–S15, S43–S44):
// - Thêm người đến muộn (NV05): trả đủ giá gói đang dùng, giữ hạn chung của bàn.
// - Ghi khách rời (NV06 theo từng vé): vé đã dùng vẫn tính đủ tiền.
// - Sửa nhập nhầm (NV07): đổi nhóm tuổi hoặc bỏ ghi rời, bắt buộc lý do, giữ trước/sau.
// - Nâng 60 → 90 phút (NV09): chỉ trước hết giờ và trước lần gia hạn đầu; giữ giờ mở.
// - Gia hạn 30/60 phút (NV10): kể cả đã hết giờ; còn hạn thì cộng vào hạn cũ, hết rồi tính từ lúc xác nhận.
// Phí nâng/gia hạn chỉ tính cho người tiếp tục dùng (chọn vé), xem trước bằng NV08.
// Sau khi chốt bill / thu đủ thì khóa thêm khách, nâng, gia hạn, sửa nhầm (vẫn ghi khách rời được).
const AGE = { adult: 'Người lớn', child: 'Trẻ em' } as const;

export function GuestTimeScreen({ code }: { code: string }) {
  const { tablesLoaded, now, table, visitId, detail, error, mode, setMode, load } = useGuestTime({
    code,
  });
  if (!tablesLoaded || !table) return <TableMissing code={code} loading={!tablesLoaded} />;

  const head = (
    <TableHead
      table={table}
      title={`Khách & thời gian · ${table.code}`}
      sub="Đếm người thực sự ăn, không đếm theo điện thoại"
    />
  );
  if (!table.visitId)
    return (
      <div className={ui.page}>
        {head}
        <NoVisit table={table} />
      </div>
    );

  const done = async () => {
    setMode('none');
    await load();
  };

  return (
    <div className={ui.page}>
      {head}
      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}
      {!detail ? (
        <p className={ui.boxText}>Đang tải lượt…</p>
      ) : (
        <Body table={table} detail={detail} now={now} mode={mode} setMode={setMode} onDone={done} />
      )}
    </div>
  );
}

function Body({
  table,
  detail,
  now,
  mode,
  setMode,
  onDone,
}: {
  table: StaffTable;
  detail: VisitDetail;
  now: number;
  mode: Mode;
  setMode: (m: Mode) => void;
  onDone: () => Promise<void>;
}) {
  const { visit, tickets, timeChanges, charges } = detail;
  const valid = tickets.filter((t) => !t.invalidatedAt);
  const staying = valid.filter((t) => !t.departedAt);
  const departed = valid.filter((t) => t.departedAt);
  const locked = table.state === 'checkout' || table.state === 'paid';
  const nowMs = Math.max(now, Date.now());
  const expired = Date.parse(visit.orderDeadline) <= nowMs;
  const left = minutesLeft(visit.orderDeadline, nowMs);

  const upgradeBlock = locked
    ? 'Bill đã chốt, không nâng gói được.'
    : visit.currentPackageMinutes !== 60
      ? 'Bàn đang dùng gói 90 phút.'
      : expired
        ? 'Đã hết giờ gọi món, chỉ còn gia hạn.'
        : timeChanges.length
          ? 'Đã gia hạn nên không nâng gói nữa.'
          : !staying.length
            ? 'Không còn khách đang dùng.'
            : null;
  const lockText = 'Bill đã chốt: không thêm khách, nâng gói, gia hạn hay sửa nhầm nữa.';

  const chargeOf = (ticketId: string, kind: 'upgrade' | 'extension') =>
    charges
      .filter((c) => c.ticketId === ticketId && c.chargeKind === kind)
      .reduce((n, c) => n + Number(c.effectiveAmountVnd ?? c.amountVnd), 0);

  const actions: { mode: Mode; label: string; disabled?: string | null }[] = [
    { mode: 'add', label: 'Thêm khách', disabled: locked ? lockText : null },
    {
      mode: 'depart',
      label: 'Ghi khách rời',
      disabled: staying.length ? null : 'Không còn khách đang dùng.',
    },
    { mode: 'upgrade', label: 'Nâng lên 90 phút', disabled: upgradeBlock },
    {
      mode: 'extend',
      label: 'Gia hạn',
      disabled: locked ? lockText : !staying.length ? 'Không còn khách đang dùng.' : null,
    },
    { mode: 'fix', label: 'Sửa nhập nhầm', disabled: locked ? lockText : null },
  ];

  return (
    <>
      <section className={ui.stats} aria-label="Khách và thời gian">
        <article className={`${ui.stat} ${ui.statLead}`}>
          <p>Đã tham gia</p>
          <strong className="num">{valid.length}</strong>
          <small>Giữ cả người rời sớm</small>
        </article>
        <article className={ui.stat}>
          <p>Đang dùng</p>
          <strong className="num">{staying.length}</strong>
          <small>
            {staying.filter((t) => t.ageCategory === 'adult').length} người lớn ·{' '}
            {staying.filter((t) => t.ageCategory === 'child').length} trẻ em
          </small>
        </article>
        <article className={ui.stat}>
          <p>Đã rời</p>
          <strong className="num">{departed.length}</strong>
          <small>Vé đã dùng vẫn tính đủ</small>
        </article>
        <article className={ui.stat}>
          <p>Gói · hạn gọi món</p>
          <strong className="num">{visit.currentPackageMinutes} phút</strong>
          <small>
            {expired ? 'Đã hết giờ lúc ' : `Còn ${left} phút · đến `}
            {clock(visit.orderDeadline)}
          </small>
        </article>
      </section>

      {locked ? (
        <p className={ui.note}>
          <Info size={17} aria-hidden="true" />
          {lockText}
        </p>
      ) : null}

      <div className={styles.actions} role="group" aria-label="Thao tác">
        {actions.map((a) => (
          <button
            key={a.mode}
            type="button"
            className={mode === a.mode ? 'btn' : 'btn btn-ghost'}
            onClick={() => setMode(mode === a.mode ? 'none' : a.mode)}
            disabled={!!a.disabled}
            title={a.disabled ?? undefined}
            aria-expanded={mode === a.mode}
          >
            {a.label}
          </button>
        ))}
      </div>
      {upgradeBlock && !locked && visit.currentPackageMinutes === 60 ? (
        <p className={styles.why}>Nâng gói: {upgradeBlock}</p>
      ) : null}

      {mode === 'add' ? <AddGuests detail={detail} onDone={onDone} onClose={() => setMode('none')} /> : null}
      {mode === 'depart' ? (
        <Depart staying={staying} visitId={visit.id} onDone={onDone} onClose={() => setMode('none')} />
      ) : null}
      {mode === 'fix' ? (
        <Fix tickets={valid} visitId={visit.id} onDone={onDone} onClose={() => setMode('none')} />
      ) : null}
      {mode === 'upgrade' || mode === 'extend' ? (
        <TimeChangeForm
          kind={mode === 'upgrade' ? 'upgrade' : 'extension'}
          detail={detail}
          staying={staying}
          expired={expired}
          onDone={onDone}
          onClose={() => setMode('none')}
        />
      ) : null}

      <section className={`${ui.box} ${styles.tickets}`}>
        <h2>Vé trong lượt</h2>
        <div className={`${styles.ticketRow} ${styles.ticketHead}`} aria-hidden="true">
          <span>Vé</span>
          <span>Nhóm</span>
          <span>Vào lúc</span>
          <span>Trạng thái</span>
          <span>Tiền vé</span>
          <span>Nâng gói</span>
          <span>Gia hạn</span>
        </div>
        {valid.map((t) => {
          const up = chargeOf(t.id, 'upgrade');
          const ext = chargeOf(t.id, 'extension');
          return (
            <div key={t.id} className={styles.ticketRow}>
              <span className={styles.no}>Vé {t.ticketNo}</span>
              <span data-label="Nhóm">{AGE[t.ageCategory]}</span>
              <span className="num" data-label="Vào lúc">
                {clock(t.joinedAt)}
              </span>
              <span data-label="Trạng thái" className={t.departedAt ? styles.left : styles.in}>
                {t.departedAt ? `Đã rời ${clock(t.departedAt)}` : 'Đang dùng'}
              </span>
              <span className="num" data-label="Tiền vé">
                {vnd(t.initialAmountVnd)}
              </span>
              <span className="num" data-label="Nâng gói">
                {up ? vnd(up) : '—'}
              </span>
              <span className="num" data-label="Gia hạn">
                {ext ? vnd(ext) : '—'}
              </span>
            </div>
          );
        })}
        <p className={ui.boxText}>Tiền vé, nâng gói và gia hạn cộng vào bill, thu cuối lượt.</p>
      </section>

      <section className={`${ui.box} ${styles.history}`}>
        <h2>Lịch sử thời gian</h2>
        <ul>
          <li>
            <span className="num">{clock(visit.openedAt)}</span>
            <span>Mở lượt · gói {timeChanges[0]?.packageBefore ?? visit.currentPackageMinutes} phút</span>
          </li>
          {timeChanges.map((c) => (
            <li key={c.id}>
              <span className="num">{clock(c.confirmedAt)}</span>
              <span>
                {c.changeKind === 'upgrade'
                  ? `Nâng gói ${c.packageBefore} → ${c.packageAfter} phút`
                  : `Gia hạn ${c.addedMinutes} phút`}
                {' · hạn '}
                <span className="num">
                  {clock(c.deadlineBefore)} → {clock(c.deadlineAfter)}
                </span>
                {c.reason ? ` · ${c.reason}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

// ---------- Thêm khách đến muộn (S10) ----------
function AddGuests({
  detail,
  onDone,
  onClose,
}: {
  detail: VisitDetail;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const { busy, adults, setAdults, children, setChildren, minutes, rate, total, save } = useAddGuests({
    detail,
    onDone,
    onClose,
  });
  // Người đến muộn trả đủ giá gói bàn đang dùng (theo chính sách chụp lúc mở), giữ hạn chung.
  return (
    <section className={`${ui.box} ${styles.panel}`}>
      <h2>Thêm người đến muộn</h2>
      <p className={ui.boxText}>
        Trả đủ giá vé theo loại tuổi. Hạn gọi món của bàn giữ nguyên, không chạy lại đồng hồ.
      </p>
      <div className={styles.row}>
        <div className={styles.field}>
          <span>Người lớn</span>
          <Stepper value={adults} min={0} max={50} label="Số người lớn thêm" onChange={setAdults} />
          {rate('adult') ? (
            <small className="num">
              {vnd(rate('adult'))} / người · gói {minutes} phút
            </small>
          ) : null}
        </div>
        <div className={styles.field}>
          <span>Trẻ em</span>
          <Stepper value={children} min={0} max={50} label="Số trẻ em thêm" onChange={setChildren} />
          {rate('child') ? <small className="num">{vnd(rate('child'))} / người</small> : null}
        </div>
        <div className={styles.sum}>
          <span>Cộng vào bill</span>
          <strong className="num">{vnd(total)}</strong>
          <small>Giá chụp lúc mở lượt; số cuối cùng do máy chủ tính.</small>
        </div>
      </div>
      <div className={styles.buttons}>
        <button
          type="button"
          className="btn"
          onClick={() => void save()}
          disabled={!!busy || adults + children === 0}
        >
          Thêm {adults + children} khách
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Thôi
        </button>
      </div>
    </section>
  );
}

// ---------- Ghi khách rời (S11) ----------
function Depart({
  staying,
  visitId,
  onDone,
  onClose,
}: {
  staying: Ticket[];
  visitId: string;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const { busy, picked, toggle, save } = useDepart({ staying, visitId, onDone, onClose });
  return (
    <section className={`${ui.box} ${styles.panel}`}>
      <h2>Ghi khách rời bàn</h2>
      <p className={ui.boxText}>
        Chọn đúng vé của người đã về. Vé đã dùng vẫn tính đủ tiền; người rời không bị tính nâng gói / gia hạn
        sau đó.
      </p>
      <div className={styles.pickList}>
        {staying.map((t) => (
          <label key={t.id} className={picked.includes(t.id) ? styles.pickOn : styles.pick}>
            <input type="checkbox" checked={picked.includes(t.id)} onChange={() => toggle(t.id)} />
            <span>
              Vé {t.ticketNo} · {AGE[t.ageCategory]}
            </span>
            <small className="num">Vào {clock(t.joinedAt)}</small>
          </label>
        ))}
      </div>
      <div className={styles.buttons}>
        <button type="button" className="btn" onClick={() => void save()} disabled={!!busy || !picked.length}>
          Ghi {picked.length || ''} khách rời
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Thôi
        </button>
      </div>
    </section>
  );
}

// ---------- Sửa nhập nhầm (S12) ----------
function Fix({
  tickets,
  visitId,
  onDone,
  onClose,
}: {
  tickets: Ticket[];
  visitId: string;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const { busy, ticketId, setTicketId, what, setWhat, reason, setReason, showErrors, ticket, save } = useFix({
    tickets,
    visitId,
    onDone,
    onClose,
  });
  return (
    <section className={`${ui.box} ${styles.panel}`}>
      <h2>Sửa số khách nhập nhầm</h2>
      <p className={ui.boxText}>
        Chỉ dùng khi ghi nhầm, không dùng để bỏ tiền vé của người đã ăn. Hệ thống giữ giá trị trước/sau, lý
        do, người và giờ sửa.
      </p>
      <div className={styles.row}>
        <label className={styles.field}>
          <span>Vé</span>
          <select
            value={ticketId}
            onChange={(e) => {
              setTicketId(e.target.value);
              setWhat('age');
            }}
          >
            {tickets.map((t) => (
              <option key={t.id} value={t.id}>
                Vé {t.ticketNo} · {AGE[t.ageCategory]}
                {t.departedAt ? ' · đã rời' : ''}
              </option>
            ))}
          </select>
        </label>
        <fieldset className={styles.radio}>
          <legend>Sửa gì</legend>
          <label>
            <input type="radio" checked={what === 'age'} onChange={() => setWhat('age')} />
            Đổi thành {ticket?.ageCategory === 'adult' ? 'trẻ em' : 'người lớn'}
          </label>
          <label className={ticket?.departedAt ? undefined : styles.disabled}>
            <input
              type="radio"
              checked={what === 'undepart'}
              onChange={() => setWhat('undepart')}
              disabled={!ticket?.departedAt}
            />
            Bỏ ghi rời (khách vẫn còn ngồi)
          </label>
        </fieldset>
      </div>
      <ReasonInput
        id="fix-reason"
        value={reason}
        onChange={setReason}
        presets={what === 'age' ? ['Ghi nhầm tuổi'] : ['Ghi nhầm khách rời']}
        invalid={showErrors && !reason.trim()}
      />
      <div className={styles.buttons}>
        <button type="button" className="btn" onClick={() => void save()} disabled={!!busy || !ticket}>
          Lưu sửa
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Thôi
        </button>
      </div>
    </section>
  );
}

// ---------- Nâng gói (S13) / Gia hạn (S14) ----------
function TimeChangeForm({
  kind,
  detail,
  staying,
  expired,
  onDone,
  onClose,
}: {
  kind: 'upgrade' | 'extension';
  detail: VisitDetail;
  staying: Ticket[];
  expired: boolean;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const {
    busy,
    minutes,
    setMinutes,
    picked,
    quote,
    quoteError,
    deadline,
    newDeadline,
    ticketOf,
    toggle,
    save,
  } = useTimeChangeForm({ kind, detail, staying, expired, onDone, onClose });
  // Xem trước phí (NV08) mỗi khi đổi số phút hoặc người tiếp tục dùng.
  return (
    <section className={`${ui.box} ${styles.panel}`}>
      <h2>{kind === 'upgrade' ? 'Nâng gói 60 → 90 phút' : 'Gia hạn giờ gọi món'}</h2>
      <p className={ui.boxText}>
        {kind === 'upgrade'
          ? 'Giữ giờ mở, hạn cộng thêm 30 phút. Phí là phần chênh giá gói, chỉ tính người tiếp tục dùng. Nâng xong vẫn gia hạn được.'
          : expired
            ? 'Bàn đã hết giờ: hạn mới tính từ lúc xác nhận. Các máy khách giữ nguyên, không cần vào lại.'
            : 'Bàn còn giờ: thời gian thêm cộng vào hạn cũ. Sau khi gia hạn thì không nâng 60 → 90 nữa.'}
      </p>

      {kind === 'extension' ? (
        <div className={ui.tabs} role="group" aria-label="Số phút gia hạn">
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

      <div className={styles.timeLayout}>
        <div>
          <p className={styles.label}>Người tiếp tục dùng</p>
          <div className={styles.pickList}>
            {staying.map((t) => (
              <label key={t.id} className={picked.includes(t.id) ? styles.pickOn : styles.pick}>
                <input type="checkbox" checked={picked.includes(t.id)} onChange={() => toggle(t.id)} />
                <span>
                  Vé {t.ticketNo} · {AGE[t.ageCategory]}
                </span>
              </label>
            ))}
          </div>
          <p className={styles.deadline}>
            Hạn gọi món: <span className="num">{clock(detail.visit.orderDeadline)}</span> →{' '}
            <strong className="num">{clock(newDeadline.toISOString())}</strong>
            <small> (máy chủ tính lại đúng lúc xác nhận)</small>
          </p>
        </div>
        <aside className={styles.quote} aria-live="polite">
          <p className={styles.label}>{kind === 'upgrade' ? 'Phí nâng gói' : 'Phí gia hạn'}</p>
          {!picked.length ? (
            <p className={ui.boxText}>Chọn ít nhất một người tiếp tục dùng.</p>
          ) : quoteError ? (
            <p className={styles.quoteError}>{quoteError}</p>
          ) : !quote ? (
            <p className={ui.boxText}>Đang tính…</p>
          ) : (
            <dl>
              {quote.charges.map((c) => {
                const t = ticketOf(c.ticketId);
                return (
                  <div key={c.ticketId}>
                    <dt>{t ? `Vé ${t.ticketNo} · ${AGE[t.ageCategory]}` : 'Vé'}</dt>
                    <dd className="num">{vnd(c.amountVnd)}</dd>
                  </div>
                );
              })}
              <div className={styles.total}>
                <dt>Cộng vào bill</dt>
                <dd className="num">{vnd(quote.totalVnd)}</dd>
              </div>
            </dl>
          )}
        </aside>
      </div>

      <div className={styles.buttons}>
        <button
          type="button"
          className="btn"
          onClick={() => void save()}
          disabled={!!busy || !picked.length || !!quoteError}
        >
          {kind === 'upgrade' ? 'Xác nhận nâng gói' : `Xác nhận gia hạn ${minutes} phút`}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Thôi
        </button>
      </div>
    </section>
  );
}
