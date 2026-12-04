'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { TableBadge, TopBar } from '@/components/Brand';
import { clearTableData, readActiveVisit } from '../(trong-ban)/GuestProvider';
import styles from './ended.module.css';

// Phiên máy kết thúc khi bàn thanh toán đủ (lượt đóng) hoặc nhân viên thu hồi máy.
// Backend hiện trả cùng một lỗi 401 cho cả hai nên màn này nói chung cho cả hai trường hợp
// (thiết kế tách riêng: khach-ket-thuc.dc.html và khach-thu-hoi.dc.html).
export function EndedScreen({ tableCode }: { tableCode: string }) {
  useEffect(() => {
    clearTableData(tableCode, readActiveVisit(tableCode));
  }, [tableCode]);

  return (
    <div className={styles.screen}>
      <TopBar>
        <TableBadge code={tableCode} />
      </TopBar>
      <section className={styles.body}>
        <svg className={styles.pop} width="84" height="84" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="27" fill="#eaf1e9" />
          <path d="M21 33l7.5 7.5L44 25" fill="none" stroke="#276446" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className={`${styles.badge} fade-up d1`}>Đã kết thúc</span>
        <h1 className="fade-up d2">Cảm ơn bạn đã ghé Sushi Dawn!</h1>
        <p className="fade-up d3">
          Máy này không còn gọi món ở bàn {tableCode}: bàn đã thanh toán xong, hoặc nhân viên đã cho máy ra
          khỏi bàn.
        </p>
        <p className={`${styles.muted} fade-up d4`}>
          Bạn vẫn đang ngồi ở bàn? Bấm nút dưới để nhập tên vào lại. Muốn gọi thêm sau khi đã thanh toán, nhờ nhân
          viên mở lượt mới.
        </p>
        <Link href={`/ban/${encodeURIComponent(tableCode)}`} className="btn btn-ghost fade-up d5">
          Vào lại bàn {tableCode}
        </Link>
      </section>
    </div>
  );
}
