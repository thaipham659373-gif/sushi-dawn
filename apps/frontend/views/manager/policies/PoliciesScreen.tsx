'use client';

import { usePolicies } from '@/controllers/manager/use-policies';
import { CalendarClock, FilePlus2, Info, X } from 'lucide-react';
import Link from 'next/link';
import ui from '@/views/shared/ui.module.css';
import { dateTime, type PolicyState, shortCode, STATE_LABEL } from '@/models/manager/policy-data';
import styles from '@/views/manager/policies/policies.module.css';
import { RateCards } from '@/views/manager/policies/RateCards';

// M18 · Gói & chính sách: bảng giá đang áp dụng cho lượt mở mới, danh sách phiên bản.
// "Tạo bản chính sách mới" sao chép bản đang áp dụng thành bản nháp (QL22) rồi mở màn soạn.

const CHIP: Record<PolicyState, string> = {
  current: ui.green,
  scheduled: ui.blue,
  past: ui.gray,
  draft: ui.amber,
};

export function PoliciesScreen({ publishedId }: { publishedId: string | null }) {
  const {
    router,
    busy,
    policies,
    current,
    error,
    setJustPublished,
    state,
    sorted,
    drafts,
    scheduled,
    published,
    createDraft,
  } = usePolicies({ publishedId });
  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>QUẢN TRỊ & BÁO CÁO</p>
        <div className={ui.headRow}>
          <div>
            <h1>Gói & chính sách</h1>
            <p className={ui.sub}>Giá vé, trẻ em, gia hạn và ưu đãi ngày lễ cho lượt mở mới</p>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => void createDraft()}
            disabled={!policies || !!busy}
          >
            <FilePlus2 size={17} aria-hidden="true" />
            {busy ? 'Đang tạo…' : 'Tạo bản chính sách mới'}
          </button>
        </div>
      </header>

      {published ? (
        <div className={styles.published} role="status">
          <span>
            Đã công bố <b>{published.name}</b>.{' '}
            {Date.parse(published.effectiveAt) > Date.now()
              ? `Lượt mở từ ${dateTime(published.effectiveAt)} sẽ dùng bảng giá này.`
              : 'Các lượt mở từ bây giờ dùng bảng giá này; bàn đang phục vụ giữ giá lúc mở.'}
          </span>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => {
              setJustPublished(null);
              router.replace('/quan-ly/chinh-sach');
            }}
            aria-label="Ẩn"
          >
            <X size={17} />
          </button>
        </div>
      ) : null}

      <p className={ui.note}>
        <Info size={18} aria-hidden="true" />
        Bàn đang phục vụ giữ chính sách tại lúc mở lượt. Công bố giá mới không đổi bill của lượt hiện tại.
      </p>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}
      {!policies && !error ? <p className={ui.boxText}>Đang tải…</p> : null}

      {policies ? (
        <>
          <div className={styles.currentHead}>
            <h2>Đang áp dụng cho lượt mở mới</h2>
            {current ? (
              <span className={styles.meta}>
                {current.name} · từ {dateTime(current.effectiveAt)}
              </span>
            ) : null}
          </div>
          {current ? (
            <RateCards policy={current} />
          ) : (
            <p className={`${ui.box} ${styles.none}`}>
              Chưa có bảng giá nào được công bố. Nhân viên chưa mở lượt được cho tới khi có bảng giá.
            </p>
          )}

          {scheduled.map((p) => (
            <p key={p.id} className={styles.scheduled}>
              <CalendarClock size={18} aria-hidden="true" />
              <span>
                <b>{p.name}</b> đã hẹn áp dụng từ <b>{dateTime(p.effectiveAt)}</b>. Lượt mở trước giờ đó vẫn
                dùng bảng giá hiện tại.
              </span>
            </p>
          ))}

          {drafts.length ? (
            <p className={styles.draftNote}>
              Đang có {drafts.length} bản nháp chưa công bố.{' '}
              <Link href={`/quan-ly/chinh-sach/${drafts[0]!.id}`}>Tiếp tục soạn {drafts[0]!.name}</Link>
            </p>
          ) : null}

          <section className={`${ui.box} ${styles.table}`}>
            <h2 className={styles.tableTitle}>Các phiên bản chính sách</h2>
            <div className={`${styles.row} ${styles.rowHead}`} aria-hidden="true">
              <span>Phiên bản</span>
              <span>Trạng thái</span>
              <span>Hiệu lực từ</span>
              <span>Công bố lúc</span>
              <span />
            </div>
            {sorted.map((p) => {
              const s = state(p);
              return (
                <div key={p.id} className={styles.row}>
                  <span className={styles.name}>
                    <b>{p.name}</b>
                    <small>{shortCode(p.versionCode)}</small>
                  </span>
                  <span>
                    <span className={`${ui.chip} ${CHIP[s]}`}>
                      {s === 'past' ? null : <i aria-hidden="true" />}
                      {STATE_LABEL[s]}
                    </span>
                  </span>
                  <span className="num">{p.status === 'draft' ? '—' : dateTime(p.effectiveAt)}</span>
                  <span className="num">{p.publishedAt ? dateTime(p.publishedAt) : '—'}</span>
                  <span className={styles.action}>
                    <Link href={`/quan-ly/chinh-sach/${p.id}`} className="btn btn-ghost">
                      {p.status === 'draft' ? 'Soạn tiếp' : 'Xem'}
                    </Link>
                  </span>
                </div>
              );
            })}
          </section>
          <p className={styles.foot}>
            Bản đã công bố không sửa được để giữ đúng bill cũ. Muốn đổi giá thì tạo bản mới rồi công bố.
          </p>
        </>
      ) : null}
    </div>
  );
}
