'use client';

import { CheckCircle2, Download, Info, LogOut, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { installState, isStandalone, onInstallChange, promptInstall } from '@/lib/install-prompt';
import { dateTime } from '../bill/bill-data';
import { useManager } from '../ManagerProvider';
import ui from '@/components/noi-bo/ui.module.css';
import styles from './settings.module.css';

// M26 · Cài app quản lý (PWA) + tài khoản đang đăng nhập + giới hạn quyền của vai trò quản lý.
// Chrome / Edge có nút cài trực tiếp; Safari trên iPhone phải dùng "Thêm vào MH chính".
// Trình duyệt chỉ cho cài khi trang mở bằng https hoặc localhost.

type Env = { secure: boolean; standalone: boolean; ios: boolean };

export function SettingsScreen() {
  const { account, expiresAt, logout, notify } = useManager();
  const [env, setEnv] = useState<Env | null>(null);
  const [install, setInstall] = useState(installState);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setEnv({
      secure: window.isSecureContext,
      standalone: isStandalone(),
      ios: /iphone|ipad|ipod/i.test(navigator.userAgent),
    });
    setInstall(installState());
    return onInstallChange(() => setInstall(installState()));
  }, []);

  const doInstall = async () => {
    setBusy(true);
    try {
      const ok = await promptInstall();
      if (ok) notify('Đã cài app. Mở "SD Quản lý" từ màn hình chính hoặc danh sách ứng dụng.');
    } finally {
      setBusy(false);
    }
  };

  const installed = env?.standalone || install.installed;

  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>CÀI ĐẶT</p>
        <h1>Cài app & tài khoản</h1>
        <p className={ui.sub}>Dùng trang quản lý như một app trên điện thoại hoặc máy tính</p>
      </header>

      <div className={styles.grid}>
        <section className={ui.box}>
          <h2 className={styles.title}>
            <MonitorSmartphone size={20} aria-hidden="true" />
            Cài app quản lý
          </h2>
          {!env ? (
            <p className={ui.boxText}>Đang kiểm tra trình duyệt…</p>
          ) : installed ? (
            <p className={styles.ok}>
              <CheckCircle2 size={18} aria-hidden="true" />
              {env.standalone
                ? 'Bạn đang mở bằng app đã cài.'
                : 'Đã cài app trên thiết bị này. Mở "SD Quản lý" từ màn hình chính hoặc danh sách ứng dụng.'}
            </p>
          ) : !env.secure ? (
            <p className={styles.warn}>
              <Info size={18} aria-hidden="true" />
              Trình duyệt chỉ cho cài app khi trang mở bằng <b>https</b> hoặc <b>localhost</b>. Địa chỉ hiện
              tại ({typeof location !== 'undefined' ? location.host : ''}) dùng http nên chỉ dùng được như
              web. Khi quán triển khai có tên miền https thì cài được bình thường.
            </p>
          ) : install.canPrompt ? (
            <>
              <p className={ui.boxText}>
                Cài để mở nhanh từ màn hình chính, chạy trong cửa sổ riêng không có thanh địa chỉ. Vẫn cần
                đăng nhập và có mạng để xem số liệu.
              </p>
              <button
                type="button"
                className={`btn ${styles.installBtn}`}
                onClick={() => void doInstall()}
                disabled={busy}
              >
                <Download size={18} aria-hidden="true" />
                Cài app Sushi Dawn Quản lý
              </button>
            </>
          ) : (
            <p className={ui.boxText}>
              Trình duyệt chưa hiện nút cài tự động. Làm theo hướng dẫn bên dưới cho thiết bị của bạn.
            </p>
          )}

          {env && !installed ? (
            <ol className={styles.steps}>
              {env.ios ? null : (
                <li>
                  <b>Android · Chrome:</b> bấm <span className={styles.key}>⋮</span> ở góc trên →{' '}
                  <b>Cài đặt ứng dụng</b> (hoặc <b>Thêm vào màn hình chính</b>) → <b>Cài đặt</b>.
                </li>
              )}
              <li>
                <b>iPhone / iPad · Safari:</b> bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên lên) →{' '}
                <b>Thêm vào MH chính</b> → <b>Thêm</b>.
              </li>
              {env.ios ? null : (
                <li>
                  <b>Máy tính · Chrome / Edge:</b> bấm biểu tượng cài đặt ở cuối thanh địa chỉ, hoặc menu{' '}
                  <span className={styles.key}>⋮</span> → <b>Truyền, lưu và chia sẻ</b> →{' '}
                  <b>Cài đặt trang dưới dạng ứng dụng</b>.
                </li>
              )}
            </ol>
          ) : null}
        </section>

        <section className={ui.box}>
          <h2 className={styles.title}>
            <ShieldCheck size={20} aria-hidden="true" />
            Tài khoản đang đăng nhập
          </h2>
          <dl className={styles.rows}>
            <div>
              <dt>Tên</dt>
              <dd>{account.displayName}</dd>
            </div>
            <div>
              <dt>Vai trò</dt>
              <dd>Quản lý · truy cập từ xa</dd>
            </div>
            <div>
              <dt>Phiên hết hạn</dt>
              <dd className="num">{expiresAt ? dateTime(expiresAt) : '—'}</dd>
            </div>
          </dl>
          <button type="button" className="btn btn-ghost" onClick={() => void logout()}>
            <LogOut size={18} aria-hidden="true" />
            Đăng xuất khỏi thiết bị này
          </button>
          <p className={styles.small}>
            Hết phiên thì app tự về màn đăng nhập. Dùng máy chung thì nhớ đăng xuất sau khi xem.
          </p>
        </section>
      </div>

      <section className={ui.box}>
        <h2 className={styles.title}>Quyền của tài khoản quản lý</h2>
        <div className={styles.perm}>
          <div>
            <h3>Được làm</h3>
            <ul>
              <li>Xem báo cáo doanh thu, tiền vào / ra, khách, thời gian phục vụ</li>
              <li>Tra cứu bill và giao dịch (chỉ xem)</li>
              <li>Quản lý thực đơn, gói & chính sách giá</li>
              <li>Tạo và khóa tài khoản nhân viên, đặt lại mật khẩu</li>
              <li>Quản lý bàn, in mã QR; cấu hình tài khoản nhận chuyển khoản</li>
            </ul>
          </div>
          <div>
            <h3>Không làm được</h3>
            <ul>
              <li>Mở bàn, nhận đơn, giao món (việc của nhân viên)</li>
              <li>Thu tiền, sửa khoản thu, hoàn tiền trên bill</li>
              <li>Sửa số liệu báo cáo: báo cáo tính từ bill đã thu</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
