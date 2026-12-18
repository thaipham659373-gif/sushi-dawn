'use client';

import { type Detail, dateTime, rateOf } from '@/models/manager/policy-data';
import styles from '@/views/manager/policies/policies.module.css';
import { vnd } from '@/views/shared/format';
import ui from '@/views/shared/ui.module.css';

// Ba thẻ tóm tắt một phiên bản chính sách: gói buffet, trẻ em & gia hạn, ưu đãi ngày lễ.

const pair = (p: Detail, kind: string, minutes: number) => {
  const a = rateOf(p.rates, kind, minutes, 'adult');
  const c = rateOf(p.rates, kind, minutes, 'child');
  return `${a ? vnd(a) : '—'} / ${c ? vnd(c) : '—'}`;
};

export function RateCards({ policy }: { policy: Detail }) {
  return (
    <div className={styles.cards}>
      <section className={ui.box}>
        <h2>Gói buffet</h2>
        <p className={ui.boxText}>60 phút và 90 phút · Chung danh sách món</p>
        <dl className={styles.rows}>
          <div>
            <dt>60 phút · người lớn / trẻ em</dt>
            <dd className="num">{pair(policy, 'package', 60)}</dd>
          </div>
          <div>
            <dt>90 phút · người lớn / trẻ em</dt>
            <dd className="num">{pair(policy, 'package', 90)}</dd>
          </div>
        </dl>
      </section>
      <section className={ui.box}>
        <h2>Trẻ em & gia hạn</h2>
        <p className={ui.boxText}>
          Dưới {policy.childUnderAge} tuổi trả {policy.childPayPercent}% (giảm {100 - policy.childPayPercent}
          %)
        </p>
        <dl className={styles.rows}>
          <div>
            <dt>Gia hạn 30 phút · lớn / trẻ</dt>
            <dd className="num">{pair(policy, 'extension', 30)}</dd>
          </div>
          <div>
            <dt>Gia hạn 60 phút · lớn / trẻ</dt>
            <dd className="num">{pair(policy, 'extension', 60)}</dd>
          </div>
        </dl>
      </section>
      <section className={ui.box}>
        <h2>Ưu đãi ngày lễ</h2>
        <p className={ui.boxText}>Từ 4 người đã tham gia trong lượt, miễn đúng 1 vé thấp nhất.</p>
        {policy.promotions.length ? (
          <ul className={styles.promos}>
            {policy.promotions.map((p) => (
              <li key={p.id}>
                <b>{p.name}</b>
                <span className="num">
                  {dateTime(p.startsAt)} → {dateTime(p.endsAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.none}>Chưa có đợt ưu đãi nào.</p>
        )}
        <p className={styles.small}>Xét theo thời điểm mở lượt. Phí gia hạn vẫn thu bình thường.</p>
      </section>
    </div>
  );
}
