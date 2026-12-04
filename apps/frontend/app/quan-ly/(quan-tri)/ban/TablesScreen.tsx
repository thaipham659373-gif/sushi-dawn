'use client';

import { ExternalLink, Info, Printer, QrCode, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { LogoMark } from '@/components/Brand';
import { api, errorText } from '@/lib/api';
import type { DiningTable, Page, TableQr } from '@/lib/manager-types';
import { CopyButton } from '../CopyButton';
import { useManager } from '../ManagerProvider';
import ui from '../ui.module.css';
import { isLocalUrl, qrImage } from './qr';
import styles from './tables.module.css';

// Bàn & mã QR. Mỗi bàn có một link cố định /ban/<mã>?k=<khóa bàn> (QL31) in thành QR dán trên bàn.
// QR chỉ đưa khách vào đúng bàn; khách gọi món được khi nhân viên đã mở lượt. Ảnh QR tạo ngay trong
// trình duyệt. In: một bàn hoặc tất cả bàn đang dùng, 4 thẻ mỗi trang A4, có đường cắt.
// Backend chưa có API thêm / đổi tên / ngừng dùng bàn nên màn này chỉ xem và in.

type Selected = { table: DiningTable; qr: TableQr | null; image: string | null; error: string };
type PrintItem = { code: string; name: string; image: string };

export function TablesScreen() {
  const { handleAuthError } = useManager();
  const [tables, setTables] = useState<DiningTable[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Selected | null>(null);
  const [printing, setPrinting] = useState<PrintItem[] | null>(null);
  const [preparing, setPreparing] = useState(false);

  const load = useCallback(async () => {
    try {
      const all: DiningTable[] = [];
      let cursor: string | null = null;
      do {
        const q: string = cursor ? '&cursor=' + encodeURIComponent(cursor) : '';
        const page: Page<DiningTable> = await api<Page<DiningTable>>('GET', '/manager/tables?limit=100' + q);
        all.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
      setTables(all);
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [handleAuthError]);

  useEffect(() => {
    void load();
  }, [load]);

  const fetchQr = async (table: DiningTable) => {
    const qr = await api<TableQr>('GET', `/manager/tables/${table.id}/qr`);
    return { qr, image: await qrImage(qr.url) };
  };

  const select = async (table: DiningTable) => {
    setSelected({ table, qr: null, image: null, error: '' });
    try {
      const { qr, image } = await fetchQr(table);
      setSelected((s) => (s?.table.id === table.id ? { table, qr, image, error: '' } : s));
    } catch (e) {
      if (handleAuthError(e)) return;
      setSelected((s) =>
        s?.table.id === table.id ? { table, qr: null, image: null, error: errorText(e) } : s,
      );
    }
  };

  const printAll = async () => {
    if (!tables || preparing) return;
    setPreparing(true);
    try {
      const items: PrintItem[] = [];
      for (const t of tables.filter((x) => x.active)) {
        const { image } = await fetchQr(t);
        items.push({ code: t.code, name: t.name, image });
      }
      setPrinting(items);
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    } finally {
      setPreparing(false);
    }
  };

  // Có danh sách cần in → đợi ảnh vẽ xong rồi mở hộp thoại in; in xong thì dọn.
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done);
    const timer = window.setTimeout(() => window.print(), 300);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  const active = tables?.filter((t) => t.active) ?? [];
  const busy = tables?.filter((t) => t.active && t.hasOpenVisit).length ?? 0;

  return (
    <>
      <div className={`${ui.page} ${styles.screenOnly}`}>
        <header className={ui.head}>
          <p className={ui.eyebrow}>CÀI ĐẶT</p>
          <div className={ui.headRow}>
            <div>
              <h1>Bàn & mã QR</h1>
              <p className={ui.sub}>
                {tables
                  ? `${active.length} bàn đang dùng · ${busy} bàn đang có khách`
                  : 'Mã QR cố định dán trên từng bàn'}
              </p>
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => void printAll()}
              disabled={!active.length || preparing}
            >
              <Printer size={17} aria-hidden="true" />
              {preparing ? 'Đang chuẩn bị…' : 'In tất cả mã QR'}
            </button>
          </div>
        </header>

        <p className={ui.note}>
          <Info size={18} aria-hidden="true" />
          Mỗi bàn một mã QR cố định: in một lần rồi dán lên bàn. Khách quét để vào đúng bàn, nhưng chỉ gọi món
          được sau khi nhân viên mở lượt.
        </p>

        {error ? (
          <p className={ui.error} role="alert">
            {error}
          </p>
        ) : null}

        <div className={`${styles.columns} ${selected ? styles.withPanel : ''}`}>
          <section className={`${styles.grid} stagger`} aria-busy={!tables} aria-label="Danh sách bàn">
            {!tables && !error ? <p className={ui.boxText}>Đang tải…</p> : null}
            {tables && !tables.length ? <p className={ui.boxText}>Chưa có bàn nào trong hệ thống.</p> : null}
            {tables?.map((t) => {
              const on = selected?.table.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`${styles.card} ${on ? styles.cardOn : ''} ${t.active ? '' : styles.cardOff}`}
                  onClick={() => void select(t)}
                  disabled={!t.active}
                  aria-pressed={on}
                >
                  <span className={styles.code}>{t.code}</span>
                  <span className={styles.name}>{t.name}</span>
                  {!t.active ? (
                    <span className={`${ui.chip} ${ui.gray}`}>Ngừng dùng</span>
                  ) : t.hasOpenVisit ? (
                    <span className={`${ui.chip} ${ui.blue}`}>
                      <i aria-hidden="true" />
                      Có khách
                    </span>
                  ) : (
                    <span className={`${ui.chip} ${ui.green}`}>
                      <i aria-hidden="true" />
                      Trống
                    </span>
                  )}
                  {t.active ? (
                    <span className={styles.qrHint}>
                      <QrCode size={15} aria-hidden="true" />
                      Mã QR
                    </span>
                  ) : null}
                </button>
              );
            })}
          </section>

          {selected ? (
            <aside className={`${ui.box} ${styles.panel}`} aria-label={`Mã QR bàn ${selected.table.code}`}>
              <div className={styles.panelHead}>
                <div>
                  <h2>Mã QR · {selected.table.code}</h2>
                  <p className={ui.boxText}>{selected.table.name}</p>
                </div>
                <button
                  type="button"
                  className={styles.close}
                  onClick={() => setSelected(null)}
                  aria-label="Đóng"
                >
                  <X size={18} />
                </button>
              </div>

              <div className={styles.qrBox}>
                {selected.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={selected.image} alt={`QR vào bàn ${selected.table.code}`} />
                ) : selected.error ? (
                  <p>{selected.error}</p>
                ) : (
                  <p>Đang tạo mã…</p>
                )}
              </div>

              {selected.qr ? (
                <>
                  {isLocalUrl(selected.qr.url) ? (
                    <p className={styles.warn}>
                      <TriangleAlert size={17} aria-hidden="true" />
                      <span>
                        Link đang trỏ về <b>localhost</b> nên điện thoại quét sẽ không mở được. Khi chạy thật,
                        đặt <code>PUBLIC_WEB_URL</code> trong file <code>.env</code> thành địa chỉ web của
                        quán rồi khởi động lại backend, sau đó in lại.
                      </span>
                    </p>
                  ) : null}
                  <label className={styles.link}>
                    Link trên mã QR
                    <input readOnly value={selected.qr.url} onFocus={(e) => e.currentTarget.select()} />
                  </label>
                  <div className={styles.buttons}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        selected.image &&
                        setPrinting([
                          { code: selected.table.code, name: selected.table.name, image: selected.image },
                        ])
                      }
                    >
                      <Printer size={17} aria-hidden="true" />
                      In mã bàn này
                    </button>
                    <CopyButton text={selected.qr.url} label="Chép link" />
                    <a className={ui.copy} href={selected.qr.url} target="_blank" rel="noreferrer">
                      <ExternalLink size={15} aria-hidden="true" />
                      Mở thử
                    </a>
                  </div>
                  <p className={styles.small}>
                    Link chứa khóa riêng của bàn: chỉ in lên QR dán tại bàn, không đăng công khai.
                  </p>
                </>
              ) : null}
            </aside>
          ) : null}
        </div>
      </div>

      {printing ? (
        <div className={styles.sheet} aria-hidden="true">
          {printing.map((item) => (
            <div key={item.code} className={styles.ticket}>
              <div className={styles.ticketBrand}>
                <LogoMark size={34} />
                <span>Sushi Dawn</span>
              </div>
              <p className={styles.ticketTable}>Bàn {item.code}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.image} alt="" />
              <p className={styles.ticketText}>Quét mã để xem thực đơn &amp; gọi món</p>
              <p className={styles.ticketSmall}>Nhân viên mở bàn trước khi bạn gọi món</p>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
