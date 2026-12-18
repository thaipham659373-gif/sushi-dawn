'use client';

import { useServePanel } from '@/controllers/staff/use-serve-panel';
import { EXCLUSION_REASONS } from '@/models/staff/order-utils';
import type { StaffOrderDetail } from '@/models/types/staff';
import { remainingOf } from '@/models/types/staff';
import { clock } from '@/views/shared/format';
import ui from '@/views/shared/ui.module.css';
import styles from '@/views/staff/order/order.module.css';
import { ReasonInput, Stepper } from '@/views/staff/shared/ReasonInput';
import { ArrowRight, Check } from 'lucide-react';

// S20 Phục vụ đơn · S21 Ghi số phần vừa giao (NV24) · S22 Sửa lượng giao nhập nhầm (NV25)
// · S23 Điều chỉnh phần chưa giao (NV21). Còn giao = duyệt − đã giao − loại sau duyệt.
// Giao đủ mọi dòng thì backend tự chuyển đơn sang Hoàn tất. Phần đã giao không hủy được,
// chỉ sửa lượng khi ghi nhầm (giữ lý do, người, giờ).

export function ServePanel({
  detail,
  onDone,
}: {
  detail: StaffOrderDetail;
  onDone: () => void | Promise<void>;
}) {
  const {
    order,
    items,
    deliveries,
    exclusions,
    busy,
    qty,
    setQty,
    excludeFor,
    setExcludeFor,
    exclude,
    setExclude,
    correctFor,
    setCorrectFor,
    correct,
    setCorrect,
    itemOf,
    remainingTotal,
    deliverOne,
    deliverAll,
    openExclude,
    saveExclude,
    openCorrect,
    saveCorrect,
    sortedDeliveries,
  } = useServePanel({ detail, onDone });
  return (
    <>
      <div className={styles.layout}>
        <section className={`${ui.box} ${styles.tableBox}`} aria-label="Lượng phục vụ từng món">
          <div className={`${styles.serveGrid} ${styles.gridHead}`} aria-hidden="true">
            <span>Món</span>
            <span>Đặt</span>
            <span>Duyệt</span>
            <span>Bị loại</span>
            <span>Đã giao</span>
            <span>Còn giao</span>
          </div>
          {items.map((item) => {
            const rest = remainingOf(item);
            const excluded = item.requestedQuantity - item.approvedQuantity + item.excludedAfter;
            const open = excludeFor === item.id && exclude;
            return (
              <div key={item.id} className={styles.itemBlock}>
                <div className={styles.serveGrid}>
                  <span className={styles.dish}>
                    <strong>{item.dishNameSnapshot}</strong>
                    <small>
                      {item.portionSpecSnapshot}
                      {item.note ? ` · Ghi chú: ${item.note}` : ''}
                    </small>
                  </span>
                  <span className="num" data-label="Đặt">
                    {item.requestedQuantity}
                  </span>
                  <span className="num" data-label="Duyệt">
                    {item.approvedQuantity}
                  </span>
                  <span className={`num ${excluded ? styles.excluded : ''}`} data-label="Bị loại">
                    {excluded}
                  </span>
                  <span className="num" data-label="Đã giao">
                    {item.served}
                  </span>
                  <span className={`num ${rest ? styles.rest : styles.done}`} data-label="Còn giao">
                    {rest ? rest : <Check size={16} aria-label="Đã đủ" />}
                  </span>
                </div>
                {rest > 0 ? (
                  <div className={styles.rowActions}>
                    <Stepper
                      value={Math.min(qty[item.id] || rest, rest)}
                      min={1}
                      max={rest}
                      label={`Số phần giao ${item.dishNameSnapshot}`}
                      onChange={(n) => setQty((s) => ({ ...s, [item.id]: n }))}
                    />
                    <button
                      type="button"
                      className={`btn ${styles.small}`}
                      onClick={() => void deliverOne(item)}
                      disabled={!!busy}
                    >
                      Ghi giao {Math.min(qty[item.id] || rest, rest)} phần
                    </button>
                    <button
                      type="button"
                      className={`btn btn-ghost ${styles.small}`}
                      onClick={() => (open ? setExcludeFor(null) : openExclude(item))}
                      aria-expanded={!!open}
                    >
                      Loại phần chưa giao
                    </button>
                  </div>
                ) : null}
                {open ? (
                  <div className={styles.inlineForm}>
                    <p className={styles.formTitle}>Điều chỉnh phần chưa giao · {item.dishNameSnapshot}</p>
                    <div className={styles.formRow}>
                      <div className={styles.formField}>
                        <span>Số phần loại</span>
                        <Stepper
                          value={exclude.quantity}
                          min={1}
                          max={rest}
                          label="Số phần loại"
                          onChange={(n) => setExclude({ ...exclude, quantity: n })}
                        />
                      </div>
                      <fieldset className={styles.kind}>
                        <legend>Trường hợp</legend>
                        <label>
                          <input
                            type="radio"
                            checked={exclude.kind === 'unavailable'}
                            onChange={() => setExclude({ ...exclude, kind: 'unavailable' })}
                          />
                          Bếp không làm tiếp được
                        </label>
                        <label>
                          <input
                            type="radio"
                            checked={exclude.kind === 'customer_cancel_unprepared'}
                            onChange={() =>
                              setExclude({
                                ...exclude,
                                kind: 'customer_cancel_unprepared',
                                reason: exclude.reason || 'Khách hủy phần chưa làm',
                              })
                            }
                          />
                          Khách hủy phần bếp chưa làm
                        </label>
                      </fieldset>
                    </div>
                    <ReasonInput
                      id={`ex-reason-${item.id}`}
                      value={exclude.reason}
                      onChange={(v) => setExclude({ ...exclude, reason: v })}
                      presets={
                        exclude.kind === 'unavailable'
                          ? EXCLUSION_REASONS
                          : ['Khách hủy phần chưa làm', 'Khách no rồi']
                      }
                      invalid={exclude.showErrors && !exclude.reason.trim()}
                    />
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={exclude.kitchenChecked}
                        onChange={(e) => setExclude({ ...exclude, kitchenChecked: e.target.checked })}
                      />
                      {exclude.kind === 'unavailable'
                        ? 'Đã kiểm tra với bếp: không làm tiếp được số phần này'
                        : `Bếp xác nhận ${exclude.quantity} phần này chưa chế biến`}
                    </label>
                    {exclude.showErrors && !exclude.kitchenChecked ? (
                      <p className={styles.fieldError}>Cần kiểm tra với bếp trước khi loại phần.</p>
                    ) : null}
                    {exclude.kind === 'unavailable' ? (
                      <label className={styles.check}>
                        <input
                          type="checkbox"
                          checked={exclude.markDishUnavailable}
                          onChange={(e) => setExclude({ ...exclude, markDishUnavailable: e.target.checked })}
                        />
                        Món đã hết · tắt đặt món này trên menu khách
                      </label>
                    ) : null}
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={`btn ${styles.small} ${styles.danger}`}
                        onClick={() => void saveExclude(item)}
                        disabled={!!busy}
                      >
                        Loại {exclude.quantity} phần
                      </button>
                      <button
                        type="button"
                        className={`btn btn-ghost ${styles.small}`}
                        onClick={() => setExcludeFor(null)}
                      >
                        Thôi
                      </button>
                    </div>
                    <p className={styles.hint}>
                      Phần loại không tính là đã giao. Nhân viên báo khách và bếp trực tiếp.
                    </p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>

        <aside className={`${ui.box} ${styles.summary}`}>
          <h2>Các lần giao</h2>
          {sortedDeliveries.length === 0 ? (
            <p className={ui.boxText}>Chưa ghi lần giao nào.</p>
          ) : (
            <ul className={styles.deliveries}>
              {sortedDeliveries.map((delivery) => {
                const item = itemOf(delivery.orderItemId);
                const editing = correctFor === delivery.id && correct;
                const maxQty = item
                  ? item.approvedQuantity - item.excludedAfter - (item.served - delivery.effectiveQuantity)
                  : delivery.effectiveQuantity;
                return (
                  <li key={delivery.id}>
                    <div className={styles.deliveryRow}>
                      <span className="num">{clock(delivery.servedAt)}</span>
                      <span>
                        {item?.dishNameSnapshot ?? 'Món'} ·{' '}
                        <strong className="num">{delivery.effectiveQuantity} phần</strong>
                        {delivery.effectiveQuantity !== delivery.quantity ? (
                          <small> (đã sửa từ {delivery.quantity})</small>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        className={styles.link}
                        onClick={() => (editing ? setCorrectFor(null) : openCorrect(delivery))}
                        aria-expanded={!!editing}
                      >
                        Sửa
                      </button>
                    </div>
                    {editing ? (
                      <div className={styles.inlineForm}>
                        <p className={styles.formTitle}>Sửa lượng giao nhập nhầm</p>
                        <div className={styles.formField}>
                          <span>Số phần đúng</span>
                          <Stepper
                            value={correct.quantity}
                            min={0}
                            max={Math.max(0, maxQty)}
                            label="Số phần đúng"
                            onChange={(n) => setCorrect({ ...correct, quantity: n })}
                          />
                        </div>
                        <ReasonInput
                          id={`corr-${delivery.id}`}
                          value={correct.reason}
                          onChange={(v) => setCorrect({ ...correct, reason: v })}
                          presets={['Ghi nhầm số phần', 'Ghi nhầm bàn']}
                          invalid={correct.showErrors && !correct.reason.trim()}
                        />
                        <div className={styles.actions}>
                          <button
                            type="button"
                            className={`btn ${styles.small}`}
                            onClick={() => void saveCorrect(delivery)}
                            disabled={!!busy}
                          >
                            Lưu sửa
                          </button>
                          <button
                            type="button"
                            className={`btn btn-ghost ${styles.small}`}
                            onClick={() => setCorrectFor(null)}
                          >
                            Thôi
                          </button>
                        </div>
                        <p className={styles.hint}>
                          Giữ lần giao gốc; ghi trước/sau, lý do, người và giờ sửa.
                        </p>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          <dl className={styles.restBox}>
            <div>
              <dt>Còn cần giao</dt>
              <dd className="num">{remainingTotal ? `${remainingTotal} phần` : 'Đã giao đủ'}</dd>
            </div>
            <div>
              <dt>Phiếu bếp</dt>
              <dd>Đã vào hàng đợi in · in khác với giao món</dd>
            </div>
          </dl>
        </aside>
      </div>

      {exclusions.length ? (
        <section className={`${ui.box} ${styles.history}`}>
          <h2>Lịch sử phần bị loại</h2>
          <ul>
            {exclusions.map((e) => (
              <li key={e.id}>
                <span className="num">{clock(e.recordedAt)}</span>
                <span>
                  {itemOf(e.orderItemId)?.dishNameSnapshot ?? 'Món'} ·{' '}
                  <strong className="num">{e.quantity} phần</strong>
                </span>
                <span className={styles.phase}>
                  {e.approvalPhase === 'before_approval' ? 'Lúc duyệt' : 'Sau duyệt'}
                </span>
                <span className={styles.reasonText}>{e.reason}</span>
              </li>
            ))}
          </ul>
          <p className={ui.boxText}>
            Không tính phần loại vào đã giao. Nhân viên đã báo khách và bếp trực tiếp.
          </p>
        </section>
      ) : null}

      <div className={styles.footer}>
        <div className={styles.actions}>
          {remainingTotal ? (
            <button type="button" className="btn" onClick={() => void deliverAll()} disabled={!!busy}>
              <ArrowRight size={18} aria-hidden="true" />
              Ghi giao hết {remainingTotal} phần còn lại
            </button>
          ) : (
            <span className={`${ui.chip} ${ui.green}`}>
              <i aria-hidden="true" />
              {order.status === 'completed' ? 'Đơn đã giao đủ' : 'Không còn phần cần giao'}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
