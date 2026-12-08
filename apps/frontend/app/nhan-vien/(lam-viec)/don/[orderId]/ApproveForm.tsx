'use client';

import { Printer } from 'lucide-react';
import { useState } from 'react';
import type { StaffOrderDetail } from '@/lib/staff-types';
import { ReasonInput, Stepper } from '../../ReasonInput';
import ui from '@/components/noi-bo/ui.module.css';
import { useCommand } from '../../use-command';
import { EXCLUSION_REASONS } from '../order-utils';
import styles from './order.module.css';

// S17 Duyệt đơn · S18 Duyệt phần còn phục vụ được · S19 Từ chối toàn bộ · hủy theo yêu cầu khách.
// NV19 nhận từng dòng {approvedQuantity, excludedQuantity, exclusionReason}; duyệt + loại phải bằng
// lượng khách đặt, phần loại phải có lý do. Có phần duyệt thì backend tạo đúng 1 phiếu bếp chung.
// "Tắt đặt món" (soldOutDishIds) là khi bếp xác nhận món đã hết: món hiện Hết món trên menu khách.

type Panel = 'none' | 'reject' | 'cancel';

export function ApproveForm({
  detail,
  onDone,
}: {
  detail: StaffOrderDetail;
  onDone: () => void | Promise<void>;
}) {
  const { order, items } = detail;
  const { run, busy, notify } = useCommand();
  const [approved, setApproved] = useState<Record<string, number>>(() =>
    Object.fromEntries(items.map((i) => [i.id, i.requestedQuantity])),
  );
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [soldOut, setSoldOut] = useState<Record<string, boolean>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [panel, setPanel] = useState<Panel>('none');
  const [panelReason, setPanelReason] = useState('');
  const [panelError, setPanelError] = useState(false);

  const excludedOf = (id: string, requested: number) => requested - (approved[id] ?? requested);
  const totalApproved = items.reduce((n, i) => n + (approved[i.id] ?? i.requestedQuantity), 0);
  const totalExcluded = items.reduce((n, i) => n + excludedOf(i.id, i.requestedQuantity), 0);
  const missingReason = items.some(
    (i) => excludedOf(i.id, i.requestedQuantity) > 0 && !reasons[i.id]?.trim(),
  );

  const decide = async (allZeroReason?: string) => {
    const body = {
      items: items.map((i) => {
        const a = allZeroReason ? 0 : (approved[i.id] ?? i.requestedQuantity);
        const excluded = i.requestedQuantity - a;
        return {
          orderItemId: i.id,
          approvedQuantity: a,
          excludedQuantity: excluded,
          ...(excluded > 0 ? { exclusionReason: (allZeroReason ?? reasons[i.id] ?? '').trim() } : {}),
        };
      }),
      soldOutDishIds: allZeroReason
        ? []
        : [
            ...new Set(
              items
                .filter((i) => soldOut[i.id] && excludedOf(i.id, i.requestedQuantity) > 0)
                .map((i) => i.dishId),
            ),
          ],
    };
    const result = await run<{ status: string }>(
      'decide',
      'POST',
      `/staff/orders/${order.id}/decisions`,
      body,
    );
    if (!result) return;
    const total = body.items.reduce((n, i) => n + i.approvedQuantity, 0);
    notify(total ? `Đã duyệt ${total} phần · Đã tạo phiếu bếp.` : 'Đã từ chối toàn bộ đơn.');
    await onDone();
  };

  const approve = () => {
    if (missingReason) return setShowErrors(true);
    void decide();
  };

  const confirmPanel = async () => {
    const reason = panelReason.trim();
    if (!reason) return setPanelError(true);
    if (panel === 'reject') return decide(reason);
    const result = await run('cancel', 'POST', `/staff/orders/${order.id}/cancellations`, { reason });
    if (!result) return;
    notify('Đã hủy đơn theo yêu cầu khách.');
    await onDone();
  };

  return (
    <>
      <div className={styles.layout}>
        <section className={`${ui.box} ${styles.tableBox}`} aria-label="Các món trong đơn">
          <div className={`${styles.grid} ${styles.gridHead}`} aria-hidden="true">
            <span>Món</span>
            <span>Khách đặt</span>
            <span>Duyệt</span>
            <span>Loại</span>
          </div>
          {items.map((item) => {
            const excluded = excludedOf(item.id, item.requestedQuantity);
            return (
              <div key={item.id} className={styles.itemBlock}>
                <div className={styles.grid}>
                  <span className={styles.dish}>
                    <strong>{item.dishNameSnapshot}</strong>
                    <small>
                      {item.portionSpecSnapshot}
                      {item.note ? ` · Ghi chú: ${item.note}` : ''}
                    </small>
                  </span>
                  <span className="num" data-label="Khách đặt">
                    {item.requestedQuantity}
                  </span>
                  <span data-label="Duyệt">
                    <Stepper
                      value={approved[item.id] ?? item.requestedQuantity}
                      min={0}
                      max={item.requestedQuantity}
                      label={`Số phần duyệt ${item.dishNameSnapshot}`}
                      onChange={(n) => setApproved((s) => ({ ...s, [item.id]: n }))}
                    />
                  </span>
                  <span className={`num ${excluded ? styles.excluded : ''}`} data-label="Loại">
                    {excluded}
                  </span>
                </div>
                {excluded > 0 ? (
                  <div className={styles.exclusion}>
                    <ReasonInput
                      id={`reason-${item.id}`}
                      label={`Lý do loại ${excluded} phần`}
                      value={reasons[item.id] ?? ''}
                      onChange={(v) => setReasons((s) => ({ ...s, [item.id]: v }))}
                      presets={EXCLUSION_REASONS}
                      invalid={showErrors && !reasons[item.id]?.trim()}
                    />
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={!!soldOut[item.id]}
                        onChange={(e) => setSoldOut((s) => ({ ...s, [item.id]: e.target.checked }))}
                      />
                      Bếp xác nhận hết · tắt đặt món này trên menu khách
                    </label>
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>

        <aside className={`${ui.box} ${styles.summary}`} aria-live="polite">
          <h2>Khi xác nhận</h2>
          <dl>
            <div>
              <dt>Phần được duyệt</dt>
              <dd className="num">{totalApproved} phần</dd>
            </div>
            <div>
              <dt>Phần loại</dt>
              <dd className="num">{totalExcluded} phần</dd>
            </div>
            <div>
              <dt>Phiếu bếp</dt>
              <dd>{totalApproved ? '1 phiếu chung của đơn' : 'Không in'}</dd>
            </div>
            <div>
              <dt>Đã phục vụ</dt>
              <dd>Chưa ghi nhận · Duyệt khác giao món</dd>
            </div>
          </dl>
          <p className={styles.hint}>
            Phần loại vẫn giữ trong lịch sử; nhân viên báo khách trực tiếp tại bàn.
          </p>
        </aside>
      </div>

      {panel !== 'none' ? (
        <section className={`${ui.box} ${styles.panel}`}>
          <h2>{panel === 'reject' ? 'Từ chối toàn bộ đơn' : 'Hủy đơn theo yêu cầu khách'}</h2>
          <p className={ui.boxText}>
            {panel === 'reject'
              ? 'Bếp không làm được món nào trong đơn. Không in phiếu bếp; khách thấy đơn bị từ chối kèm lý do.'
              : 'Khách nhờ hủy khi đơn chưa duyệt. Không in phiếu bếp.'}
          </p>
          <ReasonInput
            id="panel-reason"
            value={panelReason}
            onChange={(v) => {
              setPanelReason(v);
              setPanelError(false);
            }}
            presets={
              panel === 'reject' ? ['Bếp quá tải', ...EXCLUSION_REASONS] : ['Khách nhờ hủy', 'Khách gọi nhầm']
            }
            invalid={panelError}
          />
          <div className={styles.actions}>
            <button
              type="button"
              className={`btn ${styles.danger}`}
              onClick={() => void confirmPanel()}
              disabled={!!busy}
            >
              {panel === 'reject' ? 'Từ chối toàn bộ' : 'Hủy đơn'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setPanel('none')}>
              Thôi
            </button>
          </div>
        </section>
      ) : null}

      <div className={styles.footer}>
        {showErrors && missingReason ? (
          <p className={ui.error} role="alert">
            Cần nhập lý do cho các phần bị loại trước khi lưu.
          </p>
        ) : null}
        <div className={styles.actions}>
          <button type="button" className="btn" onClick={approve} disabled={!!busy || totalApproved === 0}>
            <Printer size={18} aria-hidden="true" />
            {busy === 'decide'
              ? 'Đang duyệt…'
              : totalExcluded
                ? `Duyệt ${totalApproved} phần & tạo phiếu bếp`
                : 'Duyệt & tạo phiếu bếp'}
          </button>
          <button
            type="button"
            className={`btn btn-ghost ${styles.dangerGhost}`}
            onClick={() => {
              setPanel('reject');
              setPanelReason('');
              setPanelError(false);
            }}
          >
            Từ chối toàn bộ
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setPanel('cancel');
              setPanelReason('Khách nhờ hủy');
              setPanelError(false);
            }}
          >
            Khách nhờ hủy
          </button>
          {totalApproved === 0 ? (
            <span className={styles.why}>Không duyệt phần nào thì dùng Từ chối toàn bộ.</span>
          ) : null}
        </div>
      </div>
    </>
  );
}
