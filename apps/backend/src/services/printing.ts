import type { Context } from './context.js';
import { receipt } from './context.js';
import type { Databases } from '../repositories/database.js';
import { one } from '../repositories/database.js';
import { check } from '../utils/errors.js';
import { token, digest } from '../utils/security.js';
export async function dispatchOutbox(db: Databases) {
  return db.finance.transaction(async (fc) => {
    const events = (
      await fc.query(
        "SELECT * FROM buffet.hang_doi_chuyen_in WHERE trang_thai='pending' ORDER BY tao_luc FOR UPDATE SKIP LOCKED LIMIT 20",
      )
    ).rows;
    for (const e of events) {
      await db.operations.query(
        `INSERT INTO buffet.cong_viec_in(ma_id,hoa_don_id,phien_ban_hoa_don,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(ma_id) DO NOTHING`,
        [
          e.id,
          e.invoice_id,
          e.invoice_revision,
          e.printer_id,
          e.document_type,
          JSON.stringify(e.document_snapshot),
          e.requested_by,
        ],
      );
      await fc.query(
        "UPDATE buffet.hang_doi_chuyen_in SET trang_thai='delivered',chuyen_luc=clock_timestamp() WHERE ma_id=$1",
        [e.id],
      );
    }
    return { delivered: events.length };
  });
}
export async function printing(op: string, x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  if (op === 'printers')
    return (
      await o.query('SELECT * FROM buffet.may_in ORDER BY tao_luc LIMIT $1 OFFSET $2', [
        x.query.limit,
        x.query.offset,
      ])
    ).rows;
  if (op === 'jobs')
    return (
      await o.query(
        'SELECT ma_id,don_goi_mon_id,hoa_don_id,loai_tai_lieu,trang_thai,du_dieu_kien_thu_lai,tao_luc,ket_thuc_luc FROM buffet.cong_viec_in ORDER BY tao_luc DESC LIMIT $1 OFFSET $2',
        [x.query.limit, x.query.offset],
      )
    ).rows;
  if (op === 'dispatch') return dispatchOutbox(db);
  return o.transaction((c) =>
    receipt(c, x, op, async () => {
      if (op === 'createPrinter')
        return one(
          c,
          "INSERT INTO buffet.may_in(ma,ten,che_do_ket_noi) VALUES($1,$2,'simulation') RETURNING *",
          [b.code, b.name],
        );
      if (op === 'createAgent') {
        const raw = token();
        const row = await one(
          c,
          'INSERT INTO buffet.tac_nhan_in(ten,ma_bam_token) VALUES($1,$2) RETURNING ma_id,ten',
          [b.name, digest(raw)],
        );
        return { ...row, token: raw };
      }
      if (op === 'revokeAgent') {
        const row = await one(
          c,
          'UPDATE buffet.tac_nhan_in SET dang_hoat_dong=false,thu_hoi_luc=clock_timestamp() WHERE ma_id=$1 RETURNING ma_id',
          [p.agentId],
        );
        check(row, 'Không thấy agent', 404);
        return row;
      }
      if (op === 'claim') {
        // Expired claims are unknown, never silently printed again.
        const expired = (
          await c.query(
            "UPDATE buffet.cong_viec_in SET trang_thai='unknown',ket_thuc_luc=clock_timestamp(),du_dieu_kien_thu_lai=false WHERE trang_thai IN ('claimed','sending') AND het_han_nhan_viec_luc<clock_timestamp() RETURNING ma_id",
          )
        ).rows;
        for (const e of expired)
          await c.query(
            "UPDATE buffet.lan_thu_in SET trang_thai='unknown',ket_thuc_luc=clock_timestamp() WHERE cong_viec_in_id=$1 AND trang_thai IN ('claimed','sending')",
            [e.id],
          );
        const job = await one(
          c,
          "SELECT * FROM buffet.cong_viec_in WHERE trang_thai='queued' AND ($1::uuid[] IS NULL OR may_in_id=ANY($1)) ORDER BY tao_luc FOR UPDATE SKIP LOCKED LIMIT 1",
          [b.printerIds ?? null],
        );
        if (!job) return { job: null };
        await c.query(
          "UPDATE buffet.cong_viec_in SET trang_thai='claimed',tac_nhan_nhan_viec_id=$2,het_han_nhan_viec_luc=clock_timestamp()+interval '2 minutes' WHERE ma_id=$1",
          [job.id, a.id],
        );
        const attempt = await one(
          c,
          "INSERT INTO buffet.lan_thu_in(cong_viec_in_id,tac_nhan_in_id,lan_thu,trang_thai) SELECT $1,$2,COALESCE(max(lan_thu),0)+1,'claimed' FROM buffet.lan_thu_in WHERE cong_viec_in_id=$1 RETURNING ma_id,lan_thu",
          [job.id, a.id],
        );
        await c.query(
          'UPDATE buffet.tac_nhan_in SET truy_cap_gan_nhat_luc=clock_timestamp() WHERE ma_id=$1',
          [a.id],
        );
        const current = (await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1', [
          job.id,
        ]))!;
        return { job: current, attempt };
      }
      const job = await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', [
        p.jobId,
      ]);
      check(job, 'Không thấy phiếu in', 404);
      if (op === 'reprint') {
        check(
          ['printed', 'unknown', 'failed'].includes(job.status),
          'Phiếu chưa kết thúc, không in lại',
        );
        return one(
          c,
          `INSERT INTO buffet.cong_viec_in(don_goi_mon_id,hoa_don_id,phien_ban_hoa_don,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id,la_in_lai,cong_viec_in_goc_id,ly_do_in_lai) VALUES($1,$2,$3,$4,$5,$6,$7,true,$8,$9) RETURNING ma_id,trang_thai`,
          [
            job.order_id,
            job.invoice_id,
            job.invoice_revision,
            job.printer_id,
            job.document_type,
            JSON.stringify(job.document_snapshot),
            a.id,
            job.id,
            b.reason,
          ],
        );
      }
      check(job.claimed_by_agent_id === a.id, 'Phiếu thuộc agent khác', 403);
      check(
        new Date(job.lease_expires_at).getTime() > Date.now(),
        'Lease đã hết, cần nhân viên kiểm tra',
      );
      if (op === 'sending') {
        check(job.status === 'claimed', 'Phiếu không ở trạng thái claimed');
        await c.query(
          "UPDATE buffet.cong_viec_in SET trang_thai='sending',bat_dau_gui_luc=clock_timestamp() WHERE ma_id=$1",
          [job.id],
        );
        await c.query(
          "UPDATE buffet.lan_thu_in SET trang_thai='sending',xac_nhan_gui_luc=clock_timestamp() WHERE cong_viec_in_id=$1 AND trang_thai='claimed'",
          [job.id],
        );
        return { id: job.id, status: 'sending' };
      }
      check(['claimed', 'sending'].includes(job.status), 'Phiếu không ở trạng thái đang in');
      if (b.status === 'printed')
        check(job.status === 'sending', 'Cần xác nhận sending trước khi printed');
      if (b.status === 'failed_safe')
        check(BigInt(b.bytesSent) === 0n, 'failed_safe chỉ khi chắc chắn chưa gửi byte nào', 400);
      const status = b.status === 'failed_safe' ? 'failed' : b.status;
      await c.query(
        'UPDATE buffet.cong_viec_in SET trang_thai=$2,ket_thuc_luc=clock_timestamp(),du_dieu_kien_thu_lai=$3 WHERE ma_id=$1',
        [job.id, status, b.status === 'failed_safe'],
      );
      await c.query(
        `UPDATE buffet.lan_thu_in SET trang_thai=$2,ket_thuc_luc=clock_timestamp(),so_byte_da_gui=$3,chi_tiet_loi_json=$4 WHERE cong_viec_in_id=$1 AND trang_thai IN ('claimed','sending')`,
        [job.id, b.status, b.bytesSent, JSON.stringify({ detail: b.detail ?? null })],
      );
      return { id: job.id, status };
    }),
  );
}
