'use client';

import styles from '@/views/manager/report/report.module.css';
import { useState } from 'react';

// Biểu đồ cột một chuỗi số liệu (một màu, không cần chú giải: tiêu đề đã nói chuỗi là gì).
// Cột bo 4px ở đầu số liệu, gốc ở đường 0; số âm (ví dụ ngày chỉ có hoàn tiền) nằm dưới đường 0.
// Di chuột / chạm / Tab vào cột để xem số; nhãn trục X thưa bớt khi nhiều mốc. Bảng số liệu nằm ngay dưới.

export type Point = { key: string; label: string; value: number; detail?: string };

const BAR = '#2b8a5e'; // đã kiểm tra: đủ độ đậm và tương phản 3:1 trên nền trắng

/** 4420000 → "4,4 tr" cho nhãn trục. */
export function compact(value: number, unit = 'đ') {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  if (unit !== 'đ') return sign + fmt(abs);
  if (abs >= 1e9) return `${sign}${fmt(abs / 1e9)} tỷ`;
  if (abs >= 1e6) return `${sign}${fmt(abs / 1e6)} tr`;
  if (abs >= 1e3) return `${sign}${fmt(abs / 1e3)}k`;
  return `${sign}${fmt(abs)}`;
}

/** Bước chia trục "đẹp" (1, 2, 5 × 10^n) để nhãn tròn số. */
function niceMax(v: number) {
  if (v <= 0) return 0;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp;
}

export function BarChart({
  title,
  points,
  format,
  unit = 'đ',
  empty = 'Chưa có số liệu trong kỳ này.',
}: {
  title: string;
  points: Point[];
  format: (v: number) => string;
  unit?: string;
  empty?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const hasData = points.some((p) => p.value !== 0);
  const top = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const bottom = niceMax(Math.max(0, ...points.map((p) => -p.value)));
  const span = top + bottom || 1;
  const zero = (top / span) * 100; // % từ trên xuống tới đường 0
  const step = Math.max(1, Math.ceil(points.length / 12));
  // Nhãn trục: đỉnh, giữa, 0 và đáy âm (nếu có); bỏ nhãn nằm quá sát nhãn khác để khỏi chồng chữ.
  const ticks = [...new Set([top, top / 2, 0, ...(bottom ? [-bottom] : [])])].filter(
    (t, i, all) => t === 0 || all.every((o, j) => j === i || o !== 0 || Math.abs(t - o) / span > 0.1),
  );

  return (
    <figure className={styles.chart}>
      <figcaption className={styles.chartTitle}>{title}</figcaption>
      {!hasData ? (
        <p className={styles.chartEmpty}>{empty}</p>
      ) : (
        <div
          className={styles.plot}
          role="img"
          aria-label={`${title}: ${points.map((p) => `${p.label} ${format(p.value)}`).join(', ')}`}
        >
          <div className={styles.axis} aria-hidden="true">
            {ticks.map((t) => (
              <span key={t} style={{ top: `${((top - t) / span) * 100}%` }}>
                {compact(t, unit)}
              </span>
            ))}
          </div>
          <div className={styles.area}>
            {ticks.map((t) => (
              <i
                key={t}
                className={t === 0 ? styles.zero : styles.grid}
                style={{ top: `${((top - t) / span) * 100}%` }}
                aria-hidden="true"
              />
            ))}
            <div className={styles.bars}>
              {points.map((p, i) => {
                const h = (Math.abs(p.value) / span) * 100;
                const neg = p.value < 0;
                return (
                  <button
                    key={p.key}
                    type="button"
                    className={styles.slot}
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    onClick={() => setActive(i)}
                    aria-label={`${p.label}: ${format(p.value)}`}
                  >
                    <span
                      className={`${styles.bar} ${neg ? styles.barNeg : ''} ${active === i ? styles.barOn : ''}`}
                      style={{
                        background: BAR,
                        animationDelay: `${Math.min(i, 30) * 18}ms`,
                        height: p.value === 0 ? 0 : `max(${h}%, 2px)`,
                        top: neg ? `${zero}%` : `calc(${zero}% - max(${h}%, 2px))`,
                      }}
                    />
                    {active === i ? (
                      <span className={styles.tip} style={{ top: `calc(${neg ? zero : zero - h}% - 8px)` }}>
                        <b>{p.label}</b>
                        {format(p.value)}
                        {p.detail ? <small>{p.detail}</small> : null}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
          <div className={styles.xLabels} aria-hidden="true">
            {points.map((p, i) => (
              <span key={p.key}>{i % step === 0 ? p.label : ''}</span>
            ))}
          </div>
        </div>
      )}
    </figure>
  );
}
