import { WifiOff } from 'lucide-react';
import { LogoMark } from '@/views/shared/Brand';
import styles from '@/views/staff/network/network.module.css';

// S02 · Cần kết nối mạng quán. Backend từ chối tài khoản nhân viên khi máy không nằm trong
// STAFF_NETWORKS (mã NETWORK_DENIED). Giao diện chỉ giải thích, không có cách vượt qua.
export function NetworkDenied() {
  return (
    <div className={styles.screen}>
      <section className={styles.card} role="alert">
        <div className={styles.brand}>
          <LogoMark size={30} />
          <span>Sushi Dawn · Nhân viên</span>
        </div>
        <span className={styles.icon} aria-hidden="true">
          <WifiOff size={26} />
        </span>
        <h1>Cần kết nối mạng quán</h1>
        <p>
          Tài khoản nhân viên chỉ dùng được trên mạng Wi-Fi hoặc mạng dây của quán. Máy này đang ở ngoài mạng
          đó nên chưa vào được.
        </p>
        <ul>
          <li>Kết nối máy vào Wi-Fi của quán rồi tải lại trang.</li>
          <li>Nếu đã ở trong quán mà vẫn báo lỗi, nhờ quản lý kiểm tra cấu hình mạng.</li>
        </ul>
        <a href="/nhan-vien" className="btn">
          Tải lại trang
        </a>
      </section>
    </div>
  );
}
