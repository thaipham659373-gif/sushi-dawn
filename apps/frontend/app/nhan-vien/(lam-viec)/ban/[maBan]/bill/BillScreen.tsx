'use client';

import { CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { clock, vnd } from '@/lib/format';
import type { StaffInvoice, StaffPayment, StaffTable } from '@/lib/staff-types';
import { METHOD_LABEL, groupLines } from '@/lib/bill';
import { digits } from '../../../bill-utils';
import { ReasonInput } from '../../../ReasonInput';
import { useStaff } from '../../../StaffProvider';
import ui from '@/components/noi-bo/ui.module.css';
import { useCommand } from '../../../use-command';
import { NoVisit, TableHead, TableMissing } from '../TableHead';
import { PaperPreviewBox } from './PaperPreviewBox';
import styles from './bill.module.css';

// Bill & thu tiền của một bàn (S25–S35, S47, S49, S50):
// - Tạm tính (draft): xử lý hết đơn/món rồi mới Chốt bill (NV32). Chốt bill khóa gọi món, thêm khách, nâng, gia hạn.
// - Đã chốt (checkout): xem/in phiếu tạm tính kèm QR (NV34/NV35), ghi từng khoản thu (NV36) bằng tiền mặt hoặc
//   chuyển khoản (ảnh chứng từ + đã kiểm tra tiền vào). Chưa nhận khoản nào thì hủy chốt được (NV33).
//   Thu đủ thì máy chủ tự xác nhận, tạo việc in bill và đóng lượt nếu đã xử lý hết đơn.
// - Sửa khoản thu ghi nhầm (NV38) và hoàn tiền (NV39) giữ khoản gốc + lịch sử.
// - Đã thu đủ mà lượt chưa tự đóng (khách còn ngồi / còn đơn): Đóng lượt khi khách rời (NV12).
// In phiếu không có nghĩa đã nhận tiền; QR chỉ in trên giấy, web khách không có QR.

type Done = { code: string; total: string; change: number; closed: boolean; closeError?: string };

export function BillScreen({ code }: { code: string }) {
  const { tables, tablesLoaded, version } = useStaff();
  const table = tables.find((t) => t.code === code);
  const visitId = table?.visitId ?? null;
  const [invoice, setInvoice] = useState<StaffInvoice | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Done | null>(null);

  const load = useCallback(async () => {
    if (!visitId) return;
    try {
      setInvoice(await api<StaffInvoice>('GET', `/staff/visits/${visitId}/invoice`));
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [visitId]);

  useEffect(() => {
    setInvoice(null);
  }, [visitId]);
  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!tablesLoaded || !table) return <TableMissing code={code} loading={!tablesLoaded} />;
  const head = (
    <TableHead
      table={table}
      title={`Bill & thu tiền · ${table.code}`}
      sub="Xử lý hết đơn và món rồi mới chốt bill"
    />
  );

  if (!table.visitId)
    return (
      <div className={ui.page}>
        {head}
        {done ? <DoneCard done={done} code={table.code} /> : <NoVisit table={table} />}
      </div>
    );

  return (
    <div className={ui.page}>
      {head}
      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}
      {done && table.state === 'paid' ? <DoneCard done={done} code={table.code} /> : null}
      {!invoice ? (
        <p className={ui.boxText}>Đang tải bill…</p>
      ) : (
        <Body table={table} invoice={invoice} reload={load} onPaid={setDone} />
      )}
    </div>
  );
}

function DoneCard({ done, code }: { done: Done; code: string }) {
  return (
    <section className={`${ui.box} ${styles.done}`} role="status">
      <CheckCircle2 size={30} aria-hidden="true" />
      <div>
        <h2>Đã thu đủ {vnd(done.total)}</h2>
        <p className={ui.boxText}>
          Bill {done.code}
          {done.change > 0 ? ` · Trả lại khách ${vnd(done.change)} tiền thừa` : ''} · Đã tạo việc in bill đã
          thanh toán.
          {done.closed
            ? ` Lượt bàn ${code} đã đóng, máy khách đã bị khóa.`
            : ` Lượt chưa đóng${done.closeError ? ` (${done.closeError})` : ''}: bấm Đóng lượt khi khách rời bàn.`}
        </p>
      </div>
      <Link href="/nhan-vien" className="btn btn-ghost">
        Về Bàn ăn
      </Link>
    </section>
  );
}

function Body({
  table,
  invoice,
  reload,
  onPaid,
}: {
  table: StaffTable;
  invoice: StaffInvoice;
  reload: () => Promise<void>;
  onPaid: (done: Done) => void;
}) {
  const total = Number(invoice.status === 'draft' ? (invoice.total ?? 0) : (invoice.totalDueVnd ?? 0));
  const remaining = invoice.status === 'draft' ? total : Number(invoice.remainingVnd ?? 0);
  const received = total - remaining;
  const lines = groupLines(invoice.items);
  const guest = invoice.guestInfo;

  return (
    <>
      <section className={ui.stats} aria-label="Tiền của lượt">
        <article className={`${ui.stat} ${ui.statLead}`}>
          <p>{invoice.status === 'draft' ? 'Tạm tính' : 'Tổng bill'}</p>
          <strong className="num">{vnd(total)}</strong>
          <small>
            {invoice.invoiceCode ? `Mã bill ${invoice.invoiceCode.slice(0, 10)}…` : 'Chưa chốt bill'}
          </small>
        </article>
        <article className={ui.stat}>
          <p>Đã nhận</p>
          <strong className="num">{vnd(received)}</strong>
          <small>
            {invoice.payments?.length ? `${invoice.payments.length} khoản` : 'Chưa nhận khoản nào'}
          </small>
        </article>
        <article className={ui.stat}>
          <p>Còn thiếu</p>
          <strong className={`num ${remaining > 0 && invoice.status === 'checkout' ? styles.due : ''}`}>
            {vnd(remaining)}
          </strong>
          <small>
            {invoice.status === 'paid'
              ? 'Đã thu đủ'
              : invoice.status === 'checkout'
                ? 'Chờ thu'
                : 'Chưa chốt'}
          </small>
        </article>
        <article className={ui.stat}>
          <p>Khách trên bill</p>
          <strong className="num">{guest?.count ?? (guest?.name ? 1 : '—')}</strong>
          <small>
            {guest?.name
              ? `${guest.name}${guest.phoneNumber ? ' · ' + guest.phoneNumber : ''}`
              : 'Từ 2 SĐT chỉ in số người'}
          </small>
        </article>
      </section>

      <div className={styles.columns}>
        <section className={ui.box}>
          <h2>{invoice.status === 'draft' ? 'Tạm tính' : 'Các khoản trên bill'}</h2>
          <ul className={styles.lines}>
            {lines.map((l) => (
              <li key={l.label}>
                <span>
                  {l.label} <small className="num">× {l.count}</small>
                </span>
                <span className="num">{vnd(l.total)}</span>
              </li>
            ))}
            <li className={styles.totalLine}>
              <span>Tổng</span>
              <span className="num">{vnd(total)}</span>
            </li>
          </ul>
          <p className={ui.boxText}>Buffet không liệt kê món; tiền mỗi dòng là tổng dòng.</p>
        </section>

        {invoice.status === 'draft' ? (
          <CheckoutPanel table={table} reload={reload} />
        ) : invoice.status === 'checkout' ? (
          <CollectPanel invoice={invoice} remaining={remaining} reload={reload} onPaid={onPaid} />
        ) : (
          <PaidPanel table={table} invoice={invoice} reload={reload} />
        )}
      </div>

      {invoice.status !== 'draft' && invoice.id ? (
        <PaperPreviewBox
          invoiceId={invoice.id}
          revision={invoice.checkoutRevision ?? 1}
          documentType={invoice.status === 'paid' ? 'paid_receipt' : 'provisional'}
          canPrint={invoice.status === 'checkout'}
          hasPayments={!!invoice.payments?.length}
        />
      ) : null}

      {invoice.payments?.length ? <PaymentsBox invoice={invoice} reload={reload} /> : null}
    </>
  );
}

// ---------- Chốt bill (S25/S26) ----------
function CheckoutPanel({ table, reload }: { table: StaffTable; reload: () => Promise<void> }) {
  const { run, busy, notify } = useCommand();
  const [confirm, setConfirm] = useState(false);
  const base = `/nhan-vien/ban/${encodeURIComponent(table.code)}`;
  const blockers = [
    table.pendingOrders
      ? { text: `${table.pendingOrders} đơn chờ duyệt`, href: `/nhan-vien/don?ban=${table.code}` }
      : null,
    table.remainingPortions
      ? { text: `${table.remainingPortions} phần đã duyệt chưa giao`, href: '/nhan-vien/giao-mon' }
      : null,
  ].filter(Boolean) as { text: string; href: string }[];

  const checkout = async () => {
    const ok = await run('checkout', 'POST', `/staff/visits/${table.visitId}/checkout`, {});
    if (!ok) return;
    notify(`Đã chốt bill ${table.code}. Bàn ngừng gọi món mới.`);
    setConfirm(false);
    await reload();
  };

  return (
    <section className={`${ui.box} ${styles.action}`}>
      <h2>Chốt bill</h2>
      {table.paymentRequests ? <p className={styles.badge}>Khách đã bấm Yêu cầu thanh toán</p> : null}
      {blockers.length ? (
        <>
          <p className={styles.blockTitle}>Chưa thể chốt bill</p>
          <ul className={styles.blockers}>
            {blockers.map((b) => (
              <li key={b.text}>
                <span>{b.text}</span>
                <Link href={b.href}>Xử lý</Link>
              </li>
            ))}
          </ul>
          <p className={ui.boxText}>
            Duyệt/từ chối hết đơn và giao hoặc loại hết phần còn lại trước khi chốt.
          </p>
        </>
      ) : confirm ? (
        <>
          <p className={ui.boxText}>
            Chốt bill sẽ khóa gọi món mới, thêm khách, nâng gói và gia hạn. Chưa nhận tiền thì vẫn hủy chốt
            được.
          </p>
          <div className={styles.buttons}>
            <button type="button" className="btn" onClick={() => void checkout()} disabled={!!busy}>
              Xác nhận chốt bill
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>
              Thôi
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={ui.boxText}>
            Đơn và món đã xử lý hết. Kiểm tra lại số khách ở tab Khách & thời gian nếu cần.
          </p>
          <div className={styles.buttons}>
            <button type="button" className="btn" onClick={() => setConfirm(true)}>
              Chốt bill
            </button>
            <Link href={`${base}/khach-thoi-gian`} className="btn btn-ghost">
              Xem khách & thời gian
            </Link>
          </div>
        </>
      )}
    </section>
  );
}

// ---------- Thu tiền (S28–S31) ----------
type PayResult = {
  paidInFull?: boolean;
  remainingVnd?: string;
  visitClosed?: boolean;
  visitCloseError?: string;
};

function CollectPanel({
  invoice,
  remaining,
  reload,
  onPaid,
}: {
  invoice: StaffInvoice;
  remaining: number;
  reload: () => Promise<void>;
  onPaid: (done: Done) => void;
}) {
  const { run, busy, notify } = useCommand();
  const [method, setMethod] = useState<'cash' | 'bank_transfer'>('cash');
  const [amount, setAmount] = useState(String(remaining));
  const [reference, setReference] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [verified, setVerified] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [cancel, setCancel] = useState<string | null>(null);
  const value = digits(amount);
  const change = method === 'cash' ? Math.max(0, value - remaining) : 0;
  const overage = method === 'bank_transfer' ? Math.max(0, value - remaining) : 0;
  const bankOk = !!invoice.bankTransferAvailable;
  const revision = invoice.checkoutRevision ?? 1;

  useEffect(() => setAmount(String(remaining)), [remaining]);

  const quick = [
    ...new Set([
      remaining,
      Math.ceil(remaining / 50_000) * 50_000,
      Math.ceil(remaining / 100_000) * 100_000,
      Math.ceil(remaining / 500_000) * 500_000,
    ]),
  ].filter((n) => n > 0);

  const after = async (result: PayResult | undefined) => {
    if (!result) return;
    if (result.paidInFull) {
      onPaid({
        code: invoice.invoiceCode ?? '',
        total: invoice.totalDueVnd ?? '0',
        change,
        closed: !!result.visitClosed,
        closeError: result.visitCloseError,
      });
      notify(change ? `Đã thu đủ. Trả khách ${vnd(change)} tiền thừa.` : 'Đã thu đủ tiền.');
    } else notify(`Đã ghi nhận ${vnd(value)}. Còn thiếu ${vnd(result.remainingVnd ?? 0)}.`);
    setReference('');
    setFiles([]);
    setVerified(false);
    setShowErrors(false);
    await reload();
  };

  const pay = async () => {
    if (value <= 0) return setShowErrors(true);
    const actualReceivedAt = new Date().toISOString();
    if (method === 'cash') {
      const result = await run<PayResult>('pay', 'POST', `/staff/invoices/${invoice.id}/payments`, {
        expectedCheckoutRevision: revision,
        method: 'cash',
        receivedAmountVnd: String(value),
        actualReceivedAt,
      });
      return after(result);
    }
    if (!reference.trim() || !files.length || !verified) return setShowErrors(true);
    const metadata = {
      expectedCheckoutRevision: revision,
      method: 'bank_transfer',
      receivedAmountVnd: String(value),
      actualReceivedAt,
      bankTransactionReference: reference.trim(),
      bankFundsVerified: true,
    };
    const form = new FormData();
    form.append('metadata', JSON.stringify(metadata));
    for (const file of files) form.append('proofImages', file);
    const signature = JSON.stringify({
      ...metadata,
      actualReceivedAt: '',
      files: files.map((f) => f.name + f.size),
    });
    const result = await run<PayResult>(
      'pay',
      'POST',
      `/staff/invoices/${invoice.id}/payments`,
      form,
      signature,
    );
    return after(result);
  };

  const confirmFull = async () => {
    const result = await run<PayResult>(
      'confirm',
      'POST',
      `/staff/invoices/${invoice.id}/payment-confirmations`,
      {
        expectedCheckoutRevision: revision,
      },
    );
    if (result) await after({ ...result, paidInFull: true });
  };

  const cancelCheckout = async () => {
    if (!cancel?.trim()) return setShowErrors(true);
    const ok = await run('cancel', 'POST', `/staff/invoices/${invoice.id}/checkout-cancellations`, {
      expectedCheckoutRevision: revision,
      reason: cancel.trim(),
    });
    if (!ok) return;
    notify('Đã hủy chốt bill. Bàn gọi món lại được nếu còn giờ.');
    setCancel(null);
    await reload();
  };

  if (remaining <= 0)
    return (
      <section className={`${ui.box} ${styles.action}`}>
        <h2>Xác nhận thu đủ</h2>
        <p className={ui.boxText}>Các khoản đã đủ số phải thu. Xác nhận để tạo bill đã thanh toán.</p>
        <button type="button" className="btn" onClick={() => void confirmFull()} disabled={!!busy}>
          Xác nhận thu đủ
        </button>
      </section>
    );

  return (
    <section className={`${ui.box} ${styles.action}`}>
      <h2>Thu tiền</h2>
      <div className={ui.tabs} role="group" aria-label="Phương thức">
        <button
          type="button"
          aria-pressed={method === 'cash'}
          className={method === 'cash' ? ui.tabOn : ui.tab}
          onClick={() => setMethod('cash')}
        >
          Tiền mặt
        </button>
        <button
          type="button"
          aria-pressed={method === 'bank_transfer'}
          className={method === 'bank_transfer' ? ui.tabOn : ui.tab}
          onClick={() => setMethod('bank_transfer')}
          disabled={!bankOk}
          title={bankOk ? undefined : 'Bill chốt lúc chưa có tài khoản nhận tiền'}
        >
          Chuyển khoản
        </button>
      </div>
      {!bankOk ? (
        <p className={styles.hint}>
          Bill này chốt lúc quán chưa có tài khoản nhận chuyển khoản nên chỉ thu được tiền mặt.{' '}
          {invoice.payments?.length
            ? 'Bill đã nhận tiền nên không chốt lại được; thu phần còn lại bằng tiền mặt.'
            : 'Muốn nhận chuyển khoản: nhờ quản lý nhập tài khoản ở mục "Nhận chuyển khoản", rồi bấm "Hủy chốt bill" bên dưới và chốt lại.'}
        </p>
      ) : null}

      <label className={styles.field}>
        <span>{method === 'cash' ? 'Khách đưa' : 'Số tiền đã vào tài khoản quán'}</span>
        <input
          inputMode="numeric"
          className="num"
          value={value ? value.toLocaleString('vi-VN') : ''}
          onChange={(e) => setAmount(e.target.value)}
          aria-invalid={(showErrors && value <= 0) || undefined}
        />
      </label>
      {method === 'cash' ? (
        <div className={styles.quick}>
          {quick.map((n) => (
            <button key={n} type="button" onClick={() => setAmount(String(n))}>
              {vnd(n)}
            </button>
          ))}
        </div>
      ) : null}

      {method === 'bank_transfer' ? (
        <>
          <label className={styles.field}>
            <span>Mã giao dịch ngân hàng</span>
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              maxLength={100}
              aria-invalid={(showErrors && !reference.trim()) || undefined}
            />
          </label>
          <label className={styles.field}>
            <span>Ảnh giao dịch nhận tiền (tối đa 5 ảnh, mỗi ảnh ≤ 5 MB)</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 5))}
            />
            {files.length ? <small>{files.length} ảnh đã chọn</small> : null}
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
            Đã kiểm tra tiền đã vào tài khoản quán (không dựa vào ảnh khách gửi)
          </label>
          {showErrors && (!reference.trim() || !files.length || !verified) ? (
            <p className={styles.error}>
              Chuyển khoản cần mã giao dịch, ảnh chứng từ và xác nhận đã kiểm tra tiền vào.
            </p>
          ) : null}
        </>
      ) : null}

      <dl className={styles.summary}>
        <div>
          <dt>Còn thiếu</dt>
          <dd className="num">{vnd(remaining)}</dd>
        </div>
        <div>
          <dt>Ghi nhận lần này</dt>
          <dd className="num">{vnd(Math.min(value, remaining))}</dd>
        </div>
        {change ? (
          <div className={styles.changeRow}>
            <dt>Tiền thừa trả khách</dt>
            <dd className="num">{vnd(change)}</dd>
          </div>
        ) : null}
        {overage ? (
          <div className={styles.changeRow}>
            <dt>Chuyển thừa (hoàn qua ngân hàng sau)</dt>
            <dd className="num">{vnd(overage)}</dd>
          </div>
        ) : null}
        {value > 0 && value < remaining ? (
          <div>
            <dt>Sau khoản này còn thiếu</dt>
            <dd className="num">{vnd(remaining - value)}</dd>
          </div>
        ) : null}
      </dl>
      <div className={styles.buttons}>
        <button type="button" className="btn" onClick={() => void pay()} disabled={!!busy}>
          {value >= remaining ? 'Ghi nhận & xác nhận thu đủ' : `Ghi nhận ${vnd(value)}`}
        </button>
      </div>
      <p className={styles.hint}>
        Tiền thừa không tính vào doanh thu. Thu đủ thì tự in bill đã thanh toán và đóng lượt nếu đã xử lý hết
        đơn.
      </p>

      {!invoice.payments?.length ? (
        cancel === null ? (
          <button type="button" className={styles.linkButton} onClick={() => setCancel('')}>
            Hủy chốt bill (chưa nhận khoản nào)
          </button>
        ) : (
          <div className={styles.inline}>
            <ReasonInput
              id="cancel-checkout"
              label="Lý do hủy chốt"
              value={cancel}
              onChange={setCancel}
              presets={['Chốt nhầm', 'Khách gọi thêm']}
              invalid={showErrors && !cancel.trim()}
            />
            <div className={styles.buttons}>
              <button
                type="button"
                className={`btn ${styles.danger}`}
                onClick={() => void cancelCheckout()}
                disabled={!!busy}
              >
                Hủy chốt bill
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setCancel(null)}>
                Thôi
              </button>
            </div>
          </div>
        )
      ) : null}
    </section>
  );
}

// ---------- Đã thu đủ (S32) + đóng lượt (S35) ----------
function PaidPanel({
  table,
  invoice,
  reload,
}: {
  table: StaffTable;
  invoice: StaffInvoice;
  reload: () => Promise<void>;
}) {
  const { run, busy, notify } = useCommand();
  const [confirm, setConfirm] = useState(false);
  const close = async () => {
    const ok = await run('close', 'POST', `/staff/visits/${table.visitId}/close`, { guestsHaveLeft: true });
    if (!ok) return;
    notify(`Đã đóng lượt ${table.code}. Bàn trống, máy khách đã khóa.`);
    await reload();
  };
  return (
    <section className={`${ui.box} ${styles.action}`}>
      <h2>Đã thu đủ</h2>
      <p className={ui.boxText}>
        {invoice.paidInFullAt ? `Thu đủ lúc ${clock(invoice.paidInFullAt)}. ` : ''}Bàn vẫn khóa gọi món. Lượt
        đóng khi khách rời bàn và mọi đơn/món đã xử lý hết.
      </p>
      {confirm ? (
        <div className={styles.buttons}>
          <button type="button" className="btn" onClick={() => void close()} disabled={!!busy}>
            Khách đã rời · Đóng lượt
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>
            Thôi
          </button>
        </div>
      ) : (
        <button type="button" className="btn" onClick={() => setConfirm(true)}>
          Đóng lượt {table.code}
        </button>
      )}
    </section>
  );
}

// ---------- Các khoản đã nhận: sửa (S33) / hoàn (S31, S34) ----------
function PaymentsBox({ invoice, reload }: { invoice: StaffInvoice; reload: () => Promise<void> }) {
  const { run, busy, notify } = useCommand();
  const [open, setOpen] = useState<{ id: string; mode: 'fix' | 'refund' } | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [kind, setKind] = useState<'overpayment' | 'sale_reduction'>('sale_reduction');
  const [reference, setReference] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [showErrors, setShowErrors] = useState(false);

  const start = (p: StaffPayment, mode: 'fix' | 'refund') => {
    setOpen({ id: p.id, mode });
    setAmount(mode === 'fix' ? p.receivedAmountVnd : '');
    setReason('');
    setKind(p.method === 'bank_transfer' ? 'overpayment' : 'sale_reduction');
    setReference('');
    setFiles([]);
    setShowErrors(false);
  };

  const save = async (p: StaffPayment) => {
    const value = digits(amount);
    if (!reason.trim() || (open?.mode === 'refund' && value <= 0)) return setShowErrors(true);
    if (open?.mode === 'fix') {
      const ok = await run('fix', 'POST', `/staff/payments/${p.id}/corrections`, {
        expectedCorrectionNo: p.correctionNo,
        receivedAmountAfterVnd: String(value),
        reason: reason.trim(),
      });
      if (!ok) return;
      notify('Đã sửa khoản thu. Khoản gốc và lịch sử sửa vẫn được giữ.');
    } else {
      const meta = {
        kind,
        amountVnd: String(value),
        method: p.method,
        actualRefundedAt: new Date().toISOString(),
        reason: reason.trim(),
        ...(reference.trim() ? { bankTransactionReference: reference.trim() } : {}),
      };
      let ok;
      if (p.method === 'bank_transfer') {
        if (!reference.trim() || !files.length) return setShowErrors(true);
        const form = new FormData();
        form.append('metadata', JSON.stringify(meta));
        for (const f of files) form.append('proofImages', f);
        ok = await run(
          'refund',
          'POST',
          `/staff/payments/${p.id}/refunds`,
          form,
          JSON.stringify({ ...meta, actualRefundedAt: '', f: files.map((f) => f.name) }),
        );
      } else ok = await run('refund', 'POST', `/staff/payments/${p.id}/refunds`, meta);
      if (!ok) return;
      notify(`Đã ghi hoàn ${vnd(value)}.`);
    }
    setOpen(null);
    await reload();
  };

  return (
    <section className={`${ui.box} ${styles.payments}`}>
      <h2>Các khoản đã nhận</h2>
      <ul>
        {invoice.payments!.map((p) => (
          <li key={p.id}>
            <div className={styles.payRow}>
              <span className="num">{clock(p.actualReceivedAt)}</span>
              <span>{METHOD_LABEL[p.method]}</span>
              <span className="num">
                Nhận {vnd(p.receivedAmountVnd)}
                {Number(p.cashChangeVnd) ? ` · thừa ${vnd(p.cashChangeVnd)}` : ''}
              </span>
              <span className="num">Áp vào bill {vnd(p.appliedAmountVnd)}</span>
              <span className={styles.payActions}>
                {p.correctionNo ? <small>đã sửa {p.correctionNo} lần</small> : null}
                <button type="button" className={styles.linkButton} onClick={() => start(p, 'fix')}>
                  Sửa
                </button>
                <button type="button" className={styles.linkButton} onClick={() => start(p, 'refund')}>
                  Hoàn tiền
                </button>
              </span>
            </div>
            {open?.id === p.id ? (
              <div className={styles.inline}>
                <p className={styles.blockTitle}>
                  {open.mode === 'fix' ? 'Sửa khoản thu ghi nhầm' : 'Ghi hoàn tiền thực tế'}
                </p>
                {open.mode === 'refund' ? (
                  <div className={ui.tabs} role="group" aria-label="Loại hoàn">
                    {p.method === 'bank_transfer' ? (
                      <button
                        type="button"
                        aria-pressed={kind === 'overpayment'}
                        className={kind === 'overpayment' ? ui.tabOn : ui.tab}
                        onClick={() => setKind('overpayment')}
                      >
                        Hoàn tiền chuyển thừa
                      </button>
                    ) : null}
                    <button
                      type="button"
                      aria-pressed={kind === 'sale_reduction'}
                      className={kind === 'sale_reduction' ? ui.tabOn : ui.tab}
                      onClick={() => setKind('sale_reduction')}
                    >
                      Hoàn giảm vé / gia hạn
                    </button>
                  </div>
                ) : null}
                <label className={styles.field}>
                  <span>{open.mode === 'fix' ? 'Số thực nhận đúng' : 'Số tiền hoàn'}</span>
                  <input
                    inputMode="numeric"
                    className="num"
                    value={digits(amount) ? digits(amount).toLocaleString('vi-VN') : ''}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </label>
                {open.mode === 'refund' && p.method === 'bank_transfer' ? (
                  <>
                    <label className={styles.field}>
                      <span>Mã giao dịch hoàn</span>
                      <input
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        maxLength={100}
                      />
                    </label>
                    <label className={styles.field}>
                      <span>Ảnh giao dịch hoàn</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 5))}
                      />
                    </label>
                  </>
                ) : null}
                <ReasonInput
                  id={`pay-${p.id}`}
                  value={reason}
                  onChange={setReason}
                  presets={
                    open.mode === 'fix'
                      ? ['Đếm nhầm tiền', 'Nhập nhầm số']
                      : ['Khách chuyển thừa', 'Giảm vé theo quản lý']
                  }
                  invalid={showErrors && !reason.trim()}
                />
                {showErrors &&
                open.mode === 'refund' &&
                p.method === 'bank_transfer' &&
                (!reference.trim() || !files.length) ? (
                  <p className={styles.error}>Hoàn chuyển khoản cần mã giao dịch và ảnh chứng từ.</p>
                ) : null}
                <div className={styles.buttons}>
                  <button type="button" className="btn" onClick={() => void save(p)} disabled={!!busy}>
                    Lưu
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setOpen(null)}>
                    Thôi
                  </button>
                </div>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <p className={ui.boxText}>Không xóa khoản thu; sửa và hoàn đều giữ khoản gốc, người, giờ và lý do.</p>
    </section>
  );
}
