// =============================================================================
// MODEL · Báo cáo: doanh thu, tiền vào/ra, khách, thời gian.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { z } from 'zod';
import { check } from '../utils/errors.js';
import type { Context, UIContext } from './shared/context.js';
import { page, pagination } from './shared/context.js';

import { reports } from './shared/run.js';

/** Doanh thu theo ngày (API cũ). (thao tác 'revenue') */
export async function revenue(x: Context): Promise<any> {
  const { from, to } = x.query;
  check(from && to, 'Cần from và to dạng YYYY-MM-DD', 400);
  check(from <= to, 'from phải trước hoặc bằng to', 400);
  const bounds = [from + 'T09:00:00+07:00', to + 'T09:00:00+07:00'];
  return (
    await x.db.finance.query(
      `WITH movement AS (
 SELECT ((thu_du_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date AS day,tong_tien_phai_thu_vnd AS revenue,0::bigint AS incoming,0::bigint AS outgoing FROM buffet.hoa_don WHERE trang_thai='paid' AND thu_du_luc >= $1::timestamptz AND thu_du_luc < $2::timestamptz
 UNION ALL SELECT ((thuc_hoan_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date,-so_tien_vnd,0,0 FROM buffet.khoan_hoan_tien WHERE loai_hoan_tien='sale_reduction' AND thuc_hoan_luc >= $1::timestamptz AND thuc_hoan_luc < $2::timestamptz
 UNION ALL SELECT ((thuc_nhan_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date,0,so_tien_thuc_nhan_vnd-tien_thua_vnd,0 FROM buffet.khoan_thanh_toan_hieu_luc WHERE thuc_nhan_luc >= $1::timestamptz AND thuc_nhan_luc < $2::timestamptz
 UNION ALL SELECT ((thuc_hoan_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date,0,0,so_tien_vnd FROM buffet.khoan_hoan_tien WHERE thuc_hoan_luc >= $1::timestamptz AND thuc_hoan_luc < $2::timestamptz)
 SELECT day::text AS day,sum(revenue)::text AS revenue_vnd,sum(incoming)::text AS cash_in_vnd,sum(outgoing)::text AS cash_out_vnd FROM movement GROUP BY day ORDER BY day LIMIT $3 OFFSET $4`,
      [...bounds, x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Thời gian dùng bàn từng lượt. (thao tác 'visitReport') */
export async function visits(x: Context): Promise<any> {
  const { from, to } = x.query;
  check(from && to, 'Cần from và to dạng YYYY-MM-DD', 400);
  check(from <= to, 'from phải trước hoặc bằng to', 400);
  const bounds = [from + 'T09:00:00+07:00', to + 'T09:00:00+07:00'];
  return (
    await x.db.operations.query(
      `SELECT v.ma_id,v.ban_an_id,v.mo_luc,v.dong_luc,extract(epoch FROM (v.dong_luc-v.mo_luc))::int AS table_seconds,count(t.ma_id) FILTER(WHERE t.huy_hieu_luc IS NULL)::int AS participants FROM buffet.luot_buffet v LEFT JOIN buffet.ve_khach t ON t.luot_buffet_id=v.ma_id WHERE v.mo_luc >= $1::timestamptz AND v.mo_luc < $2::timestamptz GROUP BY v.ma_id ORDER BY v.mo_luc LIMIT $3 OFFSET $4`,
      [...bounds, x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Thời gian chờ từng món. (thao tác 'waitReport') */
export async function dishWaits(x: Context): Promise<any> {
  const { from, to } = x.query;
  check(from && to, 'Cần from và to dạng YYYY-MM-DD', 400);
  check(from <= to, 'from phải trước hoặc bằng to', 400);
  const bounds = [from + 'T09:00:00+07:00', to + 'T09:00:00+07:00'];
  return (
    await x.db.operations.query(
      `WITH effective AS (SELECT d.*,COALESCE((SELECT so_phan_sau FROM buffet.hieu_chinh_luong_giao sc WHERE sc.lan_giao_mon_id=d.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),d.so_luong) AS effective_quantity FROM buffet.lan_giao_mon d)
 SELECT i.ma_id AS item_id,o.luot_buffet_id,i.ten_mon_chup_luc_dat,i.so_phan_khach_dat AS requested_quantity,i.so_phan_duyet AS approved_quantity,COALESCE(sum(d.effective_quantity),0)::int AS served_quantity,COALESCE((SELECT sum(e.so_luong) FROM buffet.phan_mon_bi_loai e WHERE e.chi_tiet_don_mon_id=i.ma_id),0)::int AS excluded_quantity,extract(epoch FROM (max(d.giao_luc)-o.nhan_don_luc))::int AS wait_seconds FROM buffet.chi_tiet_don_mon i JOIN buffet.don_goi_mon o ON o.ma_id=i.don_goi_mon_id LEFT JOIN effective d ON d.chi_tiet_don_mon_id=i.ma_id AND d.effective_quantity>0 WHERE o.nhan_don_luc >= $1::timestamptz AND o.nhan_don_luc < $2::timestamptz GROUP BY i.ma_id,o.nhan_don_luc,o.luot_buffet_id ORDER BY o.nhan_don_luc,i.ma_id LIMIT $3 OFFSET $4`,
      [...bounds, x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Tiền vào / tiền trả khách. (thao tác 'cashFlow') */
export async function cashFlow(x: Context): Promise<any> {
  const { from, to } = x.query;
  check(from && to, 'Cần from và to dạng YYYY-MM-DD', 400);
  check(from <= to, 'from phải trước hoặc bằng to', 400);
  const bounds = [from + 'T09:00:00+07:00', to + 'T09:00:00+07:00'];
  return (
    await x.db.finance.query(
      `SELECT * FROM (
 SELECT p.ma_id,p.hoa_don_id,p.phuong_thuc,p.thuc_nhan_luc AS occurred_at,'payment'::text AS kind,p.so_tien_thuc_nhan_vnd::text AS received_vnd,p.tien_thua_vnd::text AS cash_change_vnd,p.so_tien_ap_dung_vnd::text AS applied_vnd,(p.so_tien_thuc_nhan_vnd-p.tien_thua_vnd)::text AS incoming_vnd,'0'::text AS outgoing_vnd FROM buffet.khoan_thanh_toan_hieu_luc p
 UNION ALL SELECT r.ma_id,p.hoa_don_id,p.phuong_thuc,r.thuc_hoan_luc,r.loai_hoan_tien,'0','0','0','0',r.so_tien_vnd::text FROM buffet.khoan_hoan_tien r JOIN buffet.khoan_thanh_toan p ON p.ma_id=r.khoan_thanh_toan_id
 ) m WHERE occurred_at >= $1::timestamptz AND occurred_at < $2::timestamptz ORDER BY occurred_at,ma_id LIMIT $3 OFFSET $4`,
      [...bounds, x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Khách và lượt theo ngày. (thao tác 'guestReport') */
export async function guests(x: Context): Promise<any> {
  const { from, to } = x.query;
  check(from && to, 'Cần from và to dạng YYYY-MM-DD', 400);
  check(from <= to, 'from phải trước hoặc bằng to', 400);
  const bounds = [from + 'T09:00:00+07:00', to + 'T09:00:00+07:00'];
  return (
    await x.db.operations.query(
      `SELECT ((v.mo_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date::text AS day,count(DISTINCT v.ma_id)::int AS visits,count(t.ma_id) FILTER(WHERE t.huy_hieu_luc IS NULL)::int AS participants,count(t.ma_id) FILTER(WHERE t.huy_hieu_luc IS NULL AND t.nhom_tuoi='adult')::int AS adults,count(t.ma_id) FILTER(WHERE t.huy_hieu_luc IS NULL AND t.nhom_tuoi='child')::int AS children FROM buffet.luot_buffet v LEFT JOIN buffet.ve_khach t ON t.luot_buffet_id=v.ma_id WHERE v.mo_luc >= $1::timestamptz AND v.mo_luc < $2::timestamptz GROUP BY day ORDER BY day LIMIT $3 OFFSET $4`,
      [...bounds, x.query.limit, x.query.offset],
    )
  ).rows;
}

/** QL01 · Tổng quan doanh thu / khách. */
export async function overview(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    pg = pagination(x);
  const from = z.string().date().parse(x.query.fromBusinessDate),
    to = z.string().date().parse(x.query.toBusinessDate);
  check(from <= to, 'Khoảng ngày không hợp lệ', 400);
  const end = new Date(to + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + 1);
  const ctx = {
    ...x,
    query: { from, to: end.toISOString().slice(0, 10), limit: pg.limit + 1, offset: pg.offset },
  };
  const revenue = await reports('revenue', {
    ...ctx,
    query: { ...ctx.query, limit: 100000, offset: 0 },
  });
  const visits = await reports('visitReport', {
    ...ctx,
    query: { ...ctx.query, limit: 100000, offset: 0 },
  });
  return {
    revenueVnd: revenue.reduce((s: any, r: any) => s + BigInt(r.revenue_vnd), 0n).toString(),
    cashInVnd: revenue.reduce((s: any, r: any) => s + BigInt(r.cash_in_vnd), 0n).toString(),
    cashOutVnd: revenue.reduce((s: any, r: any) => s + BigInt(r.cash_out_vnd), 0n).toString(),
    visits: visits.length,
    guests: visits.reduce((s: any, r: any) => s + r.participants, 0),
  };
}

/** QL02 · Doanh thu theo ngày / tháng / năm. */
export async function revenueReport(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    pg = pagination(x);
  const from = z.string().date().parse(x.query.fromBusinessDate),
    to = z.string().date().parse(x.query.toBusinessDate);
  check(from <= to, 'Khoảng ngày không hợp lệ', 400);
  const end = new Date(to + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + 1);
  const ctx = {
    ...x,
    query: { from, to: end.toISOString().slice(0, 10), limit: pg.limit + 1, offset: pg.offset },
  };
  const action = 'revenue';
  const rows = await reports(action, {
    ...ctx,
    query: {
      ...ctx.query,
      limit: 100000,
      offset: 0,
    },
  });
  const grouped = new Map<string, any>();
  for (const r of rows) {
    const day = String(r.day).slice(0, 10),
      key =
        x.query.groupBy === 'year'
          ? day.slice(0, 4)
          : x.query.groupBy === 'month'
            ? day.slice(0, 7)
            : day;
    const t = grouped.get(key) ?? {
      period: key,
      revenueVnd: 0n,
      cashInVnd: 0n,
      cashOutVnd: 0n,
    };
    t.revenueVnd += BigInt(r.revenue_vnd);
    t.cashInVnd += BigInt(r.cash_in_vnd);
    t.cashOutVnd += BigInt(r.cash_out_vnd);
    grouped.set(key, t);
  }
  return page(
    x,
    [...grouped.values()].slice(pg.offset, pg.offset + pg.limit + 1).map((r) => ({
      ...r,
      revenueVnd: String(r.revenueVnd),
      cashInVnd: String(r.cashInVnd),
      cashOutVnd: String(r.cashOutVnd),
    })),
  );
}

/** QL03 · Tiền vào và tiền trả khách. */
export async function cashFlowReport(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    pg = pagination(x);
  const from = z.string().date().parse(x.query.fromBusinessDate),
    to = z.string().date().parse(x.query.toBusinessDate);
  check(from <= to, 'Khoảng ngày không hợp lệ', 400);
  const end = new Date(to + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + 1);
  const ctx = {
    ...x,
    query: { from, to: end.toISOString().slice(0, 10), limit: pg.limit + 1, offset: pg.offset },
  };
  return page(x, await reports('cashFlow', ctx));
}

/** QL04 · Thống kê khách. */
export async function guestReport(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    pg = pagination(x);
  const from = z.string().date().parse(x.query.fromBusinessDate),
    to = z.string().date().parse(x.query.toBusinessDate);
  check(from <= to, 'Khoảng ngày không hợp lệ', 400);
  const end = new Date(to + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + 1);
  const ctx = {
    ...x,
    query: { from, to: end.toISOString().slice(0, 10), limit: pg.limit + 1, offset: pg.offset },
  };
  const rows = await reports('guestReport', {
    ...ctx,
    query: { ...ctx.query, limit: 100000, offset: 0 },
  });
  const grouped = new Map<string, any>();
  for (const row of rows) {
    const day = String(row.day);
    const key =
      x.query.groupBy === 'year'
        ? day.slice(0, 4)
        : x.query.groupBy === 'month'
          ? day.slice(0, 7)
          : day;
    const value = grouped.get(key) ?? {
      day: key,
      visits: 0,
      participants: 0,
      adults: 0,
      children: 0,
    };
    for (const field of ['visits', 'participants', 'adults', 'children'])
      value[field] += Number(row[field]);
    grouped.set(key, value);
  }
  return page(x, [...grouped.values()].slice(pg.offset, pg.offset + pg.limit + 1));
}

/** QL05 · Thời gian dùng bàn. */
export async function tableTimes(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    pg = pagination(x);
  const from = z.string().date().parse(x.query.fromBusinessDate),
    to = z.string().date().parse(x.query.toBusinessDate);
  check(from <= to, 'Khoảng ngày không hợp lệ', 400);
  const end = new Date(to + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + 1);
  const ctx = {
    ...x,
    query: { from, to: end.toISOString().slice(0, 10), limit: pg.limit + 1, offset: pg.offset },
  };
  const action = 'visitReport';
  const rows = await reports(action, {
    ...ctx,
    query: {
      ...ctx.query,
      limit: pg.limit + 1,
      offset: pg.offset,
    },
  });
  return page(x, rows);
}

/** QL06 · Thời gian chờ món. */
export async function dishWaitTimes(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    pg = pagination(x);
  const from = z.string().date().parse(x.query.fromBusinessDate),
    to = z.string().date().parse(x.query.toBusinessDate);
  check(from <= to, 'Khoảng ngày không hợp lệ', 400);
  const end = new Date(to + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + 1);
  const ctx = {
    ...x,
    query: { from, to: end.toISOString().slice(0, 10), limit: pg.limit + 1, offset: pg.offset },
  };
  const action = 'waitReport';
  const rows = await reports(action, {
    ...ctx,
    query: {
      ...ctx.query,
      limit: pg.limit + 1,
      offset: pg.offset,
    },
  });
  return page(x, rows);
}
