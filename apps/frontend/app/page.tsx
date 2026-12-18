import { TopBar } from '@/views/shared/Brand';
import styles from '@/app/home.module.css';

// Trang gốc: khách mở tên miền mà không qua QR. Khách gọi món luôn đi từ QR trên bàn
// (/ban/<mã>?k=...). Trang giới thiệu đầy đủ (CC01) làm sau nếu cần.
export default function HomePage() {
  return (
    <div className={styles.screen}>
      <TopBar />
      <section className={styles.body}>
        <h1 className="fade-up d1">Buffet sushi, gọi món ngay tại bàn</h1>
        <p className="fade-up d2">Quét mã QR dán trên bàn để nhập tên và bắt đầu gọi món.</p>
        <p className={`${styles.muted} fade-up d3`}>Mở cửa 09:00–22:00 · Gói 60 hoặc 90 phút</p>
      </section>
    </div>
  );
}
