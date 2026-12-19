// =============================================================================
// MODEL · In phiếu: máy in, hàng đợi in, chương trình in.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { z } from 'zod';
import { check } from '../utils/errors.js';
import { digest, token } from '../utils/security.js';
import { obj, text, uid } from '../validators/ui.js';
import type { Databases } from './db.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import { page, pagination, receipt } from './shared/context.js';

import { printing } from './shared/run.js';

/** Chuyển việc in bill từ CSDL tài chính sang hàng đợi in (chạy định kỳ ở server.ts). */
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

/** Danh sách máy in. (thao tác 'printers') */
export async function listPrinters(x: Context): Promise<any> {
  const { db } = x,
    o = db.operations;
  return (
    await o.query('SELECT * FROM buffet.may_in ORDER BY tao_luc LIMIT $1 OFFSET $2', [
      x.query.limit,
      x.query.offset,
    ])
  ).rows;
}

/** Thêm máy in. (thao tác 'createPrinter') */
export async function createPrinter(x: Context): Promise<any> {
  const { db, body: b } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'createPrinter', async () => {
      return one(
        c,
        "INSERT INTO buffet.may_in(ma,ten,che_do_ket_noi) VALUES($1,$2,'simulation') RETURNING *",
        [b.code, b.name],
      );
    }),
  );
}

/** Cấp khóa cho chương trình in. (thao tác 'createAgent') */
export async function createAgent(x: Context): Promise<any> {
  const { db, body: b } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'createAgent', async () => {
      const raw = token();
      const row = await one(
        c,
        'INSERT INTO buffet.tac_nhan_in(ten,ma_bam_token) VALUES($1,$2) RETURNING ma_id,ten',
        [b.name, digest(raw)],
      );
      return { ...row, token: raw };
    }),
  );
}

/** Thu hồi chương trình in. (thao tác 'revokeAgent') */
export async function revokeAgent(x: Context): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'revokeAgent', async () => {
      const row = await one(
        c,
        'UPDATE buffet.tac_nhan_in SET dang_hoat_dong=false,thu_hoi_luc=clock_timestamp() WHERE ma_id=$1 RETURNING ma_id',
        [p.agentId],
      );
      check(row, 'Không thấy agent', 404);
      return row;
    }),
  );
}

/** Việc in (API cũ). (thao tác 'jobs') */
export async function listJobs(x: Context): Promise<any> {
  const { db } = x,
    o = db.operations;
  return (
    await o.query(
      'SELECT ma_id,don_goi_mon_id,hoa_don_id,loai_tai_lieu,trang_thai,du_dieu_kien_thu_lai,tao_luc,ket_thuc_luc FROM buffet.cong_viec_in ORDER BY tao_luc DESC LIMIT $1 OFFSET $2',
      [x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Chuyển hàng đợi in từ tài chính sang vận hành. (thao tác 'dispatch') */
export async function dispatch(x: Context): Promise<any> {
  const { db } = x;
  return dispatchOutbox(db);
}

/** In lại. (thao tác 'reprint') */
export async function reprint(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'reprint', async () => {
      const job = await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', [
        p.jobId,
      ]);
      check(job, 'Không thấy phiếu in', 404);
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
    }),
  );
}

/** Chương trình in nhận việc. (thao tác 'claim') */
export async function claim(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'claim', async () => {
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
      const current = (await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1', [job.id]))!;
      return { job: current, attempt };
    }),
  );
}

/** Ghi mốc đang gửi lệnh in. (thao tác 'sending') */
export async function markSending(x: Context): Promise<any> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'sending', async () => {
      const job = await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', [
        p.jobId,
      ]);
      check(job, 'Không thấy phiếu in', 404);
      check(job.claimed_by_agent_id === a.id, 'Phiếu thuộc agent khác', 403);
      check(
        new Date(job.lease_expires_at).getTime() > Date.now(),
        'Lease đã hết, cần nhân viên kiểm tra',
      );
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
    }),
  );
}

/** Ghi kết quả in. (thao tác 'printResult') */
export async function recordResult(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'printResult', async () => {
      const job = await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', [
        p.jobId,
      ]);
      check(job, 'Không thấy phiếu in', 404);
      check(job.claimed_by_agent_id === a.id, 'Phiếu thuộc agent khác', 403);
      check(
        new Date(job.lease_expires_at).getTime() > Date.now(),
        'Lease đã hết, cần nhân viên kiểm tra',
      );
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

/** NV41 · Hàng đợi in. */
export async function jobsForStaff(x: UIContext): Promise<any> {
  const { db } = x,
    o = db.operations,
    pg = pagination(x);
  return page(
    x,
    (
      await o.query(
        'SELECT ma_id,don_goi_mon_id,hoa_don_id,phien_ban_hoa_don,loai_tai_lieu,trang_thai,tao_luc,ket_thuc_luc,du_dieu_kien_thu_lai,la_in_lai FROM buffet.cong_viec_in WHERE ($1::text IS NULL OR trang_thai=$1) AND ($2::text IS NULL OR loai_tai_lieu=$2) ORDER BY tao_luc DESC,ma_id LIMIT $3 OFFSET $4',
        [x.query.status ?? null, x.query.documentType ?? null, pg.limit + 1, pg.offset],
      )
    ).rows,
  );
}

/** NV42 · Chi tiết việc in. */
export async function jobDetail(x: UIContext): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  const job = await one(o, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1', [p.printJobId]);
  check(job, 'Không thấy phiếu', 404);
  return {
    job,
    attempts: (
      await o.query('SELECT * FROM buffet.lan_thu_in WHERE cong_viec_in_id=$1 ORDER BY lan_thu', [
        job.id,
      ])
    ).rows,
    resolutions: (
      await o.query(
        'SELECT * FROM buffet.doi_chieu_ket_qua_in WHERE cong_viec_in_id=$1 ORDER BY ghi_nhan_luc',
        [job.id],
      )
    ).rows,
  };
}

/** NV43 · In lại có lý do. */
export async function reprintFromStaff(x: UIContext): Promise<any> {
  const { db, params: p, body: b } = x,
    o = db.operations;
  const job = await one(o, 'SELECT trang_thai FROM buffet.cong_viec_in WHERE ma_id=$1', [
    p.printJobId,
  ]);
  check(job, 'Không thấy phiếu', 404);
  if (job.status === 'unknown')
    check(b.paperChecked === true, 'Phải kiểm tra giấy trước khi in lại', 422);
  return printing('reprint', {
    ...x,
    params: { jobId: p.printJobId! },
    body: { reason: text.parse(b.reason) },
  });
}

/** NV44 · Ghi kết quả kiểm tra giấy. */
export async function resolveJob(x: UIContext): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'ui:NV44', async () => {
      const data = obj({
        observedResult: z.enum(['printed', 'not_printed']),
        reason: text,
        paperChecked: z.literal(true),
      }).parse(b);
      const job = await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', [
        p.printJobId,
      ]);
      check(job, 'Không thấy phiếu', 404);
      check(
        job.status === 'unknown' ||
          (['claimed', 'sending'].includes(job.status) &&
            new Date(job.lease_expires_at).getTime() < Date.now()),
        'Phiếu còn lease hoặc chưa cần đối chiếu',
      );
      await c.query(
        "UPDATE buffet.lan_thu_in SET trang_thai='unknown',ket_thuc_luc=clock_timestamp() WHERE cong_viec_in_id=$1 AND trang_thai IN ('claimed','sending')",
        [job.id],
      );
      await c.query(
        'INSERT INTO buffet.doi_chieu_ket_qua_in(cong_viec_in_id,ket_qua,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4)',
        [job.id, data.observedResult, data.reason, a.id],
      );
      return one(
        c,
        'UPDATE buffet.cong_viec_in SET trang_thai=$2,du_dieu_kien_thu_lai=$3,ket_thuc_luc=clock_timestamp() WHERE ma_id=$1 RETURNING ma_id,trang_thai',
        [
          job.id,
          data.observedResult === 'printed' ? 'printed' : 'failed',
          data.observedResult === 'not_printed',
        ],
      );
    }),
  );
}

/** IN01 · Chương trình in báo đang chạy. */
export async function agentHeartbeat(x: UIContext): Promise<any> {
  const { db, body: b, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'ui:IN01', async () => {
      obj({
        agentVersion: text,
        printerStatus: z
          .array(obj({ printerId: uid, reachable: z.boolean(), summary: z.string().max(500) }))
          .max(100),
        reportedAt: z.string().datetime({ offset: true }),
      }).parse(b);
      await c.query(
        'UPDATE buffet.tac_nhan_in SET truy_cap_gan_nhat_luc=clock_timestamp() WHERE ma_id=$1',
        [a.id],
      );
      return { serverTime: new Date().toISOString() };
    }),
  );
}

/** IN02 · Nhận một việc in. */
export async function agentClaim(x: UIContext): Promise<any> {
  const { body: b } = x;
  const data = obj({
    printerIds: z.array(uid).min(1),
    waitSeconds: z.number().int().min(0).max(20).optional(),
  }).parse(b);
  const result = await printing('claim', { ...x, body: { printerIds: data.printerIds } });
  return { ...result, job: result.job ? { ...result.job, claimId: result.attempt.id } : null };
}

/** IN03 · Lấy nội dung phiếu. */
export async function agentDocument(x: UIContext): Promise<any> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  let jobId = p.printJobId;
  if (p.attemptId) {
    const at = await one(o, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', [p.attemptId]);
    check(at && at.print_agent_id === a.id, 'Không thấy lần thử của agent', 404);
    jobId = at.print_job_id;
  }
  return o.transaction(async (c) => {
    const execute = async () => {
      const job = await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', [
        jobId,
      ]);
      check(job && job.claimed_by_agent_id === a.id, 'Phiếu không thuộc agent', 403);
      check(
        ['claimed', 'sending'].includes(job.status) &&
          new Date(job.lease_expires_at).getTime() > Date.now(),
        'Lease không còn hiệu lực',
      );
      const at = await one(
        c,
        "SELECT * FROM buffet.lan_thu_in WHERE cong_viec_in_id=$1 AND tac_nhan_in_id=$2 AND trang_thai IN ('claimed','sending') ORDER BY lan_thu DESC LIMIT 1",
        [job.id, a.id],
      );
      check(at, 'Không thấy claim hiện tại');
      return {
        jobId: job.id,
        document: job.document_snapshot,
        documentType: job.document_type,
      };
    };
    return execute();
  });
}

/** IN04 · Gia hạn giữ việc in. */
export async function agentRenewLease(x: UIContext): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    o = db.operations;
  let jobId = p.printJobId;
  if (p.attemptId) {
    const at = await one(o, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', [p.attemptId]);
    check(at && at.print_agent_id === a.id, 'Không thấy lần thử của agent', 404);
    jobId = at.print_job_id;
  }
  return o.transaction(async (c) => {
    const execute = async () => {
      const job = await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', [
        jobId,
      ]);
      check(job && job.claimed_by_agent_id === a.id, 'Phiếu không thuộc agent', 403);
      check(
        ['claimed', 'sending'].includes(job.status) &&
          new Date(job.lease_expires_at).getTime() > Date.now(),
        'Lease không còn hiệu lực',
      );
      const at = await one(
        c,
        "SELECT * FROM buffet.lan_thu_in WHERE cong_viec_in_id=$1 AND tac_nhan_in_id=$2 AND trang_thai IN ('claimed','sending') ORDER BY lan_thu DESC LIMIT 1",
        [job.id, a.id],
      );
      check(at, 'Không thấy claim hiện tại');
      check(b.claimId === at.id, 'Claim cũ hoặc thuộc agent khác', 409, 'STALE_CLAIM');
      check(job.status === 'claimed', 'Chỉ gia hạn khi chưa sending');
      await c.query(
        "UPDATE buffet.cong_viec_in SET het_han_nhan_viec_luc=clock_timestamp()+interval '2 minutes' WHERE ma_id=$1",
        [job.id],
      );
      return { claimId: at.id, renewed: true };
    };
    return receipt(c, x, 'ui:IN04', execute);
  });
}

/** IN05 · Ghi bắt đầu một lần in. */
export async function agentStartAttempt(x: UIContext): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    o = db.operations;
  let jobId = p.printJobId;
  if (p.attemptId) {
    const at = await one(o, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', [p.attemptId]);
    check(at && at.print_agent_id === a.id, 'Không thấy lần thử của agent', 404);
    jobId = at.print_job_id;
  }
  return o.transaction(async (c) => {
    const execute = async () => {
      const job = await one(c, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', [
        jobId,
      ]);
      check(job && job.claimed_by_agent_id === a.id, 'Phiếu không thuộc agent', 403);
      check(
        ['claimed', 'sending'].includes(job.status) &&
          new Date(job.lease_expires_at).getTime() > Date.now(),
        'Lease không còn hiệu lực',
      );
      const at = await one(
        c,
        "SELECT * FROM buffet.lan_thu_in WHERE cong_viec_in_id=$1 AND tac_nhan_in_id=$2 AND trang_thai IN ('claimed','sending') ORDER BY lan_thu DESC LIMIT 1",
        [job.id, a.id],
      );
      check(at, 'Không thấy claim hiện tại');
      check(b.claimId === at.id, 'Claim cũ hoặc thuộc agent khác', 409, 'STALE_CLAIM');
      check(Number(b.attemptNo) === at.attempt_no, 'Số lần thử không khớp');
      return { attempt: at, claimId: at.id };
    };
    return receipt(c, x, 'ui:IN05', execute);
  });
}

/** IN06 · Ghi mốc trước khi gửi máy in. */
export async function agentSending(x: UIContext): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    o = db.operations;
  if (p.attemptId) {
    const at = await one(o, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', [p.attemptId]);
    check(at && at.print_agent_id === a.id, 'Không thấy lần thử của agent', 404);
  }
  const at = await one(o, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', [p.attemptId]);
  check(
    at && at.print_agent_id === a.id && b.claimId === at.id,
    'Claim không khớp',
    409,
    'STALE_CLAIM',
  );
  const params = { jobId: at.print_job_id };
  return printing('sending', { ...x, params, body: {} });
}

/** IN07 · Báo kết quả in. */
export async function agentResult(x: UIContext): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    o = db.operations;
  if (p.attemptId) {
    const at = await one(o, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', [p.attemptId]);
    check(at && at.print_agent_id === a.id, 'Không thấy lần thử của agent', 404);
  }
  const at = await one(o, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', [p.attemptId]);
  check(
    at && at.print_agent_id === a.id && b.claimId === at.id,
    'Claim không khớp',
    409,
    'STALE_CLAIM',
  );
  const params = { jobId: at.print_job_id };
  const data = obj({
    claimId: uid,
    outcome: z.enum(['sent_confirmed', 'failed_before_send', 'unknown']),
    bytesSent: z.number().int().min(0).safe(),
    errorDetail: z.record(z.unknown()).optional(),
    deviceAcknowledgement: z.record(z.unknown()).optional(),
  }).parse(b);
  return printing('printResult', {
    ...x,
    params,
    body: {
      status:
        data.outcome === 'sent_confirmed'
          ? 'printed'
          : data.outcome === 'failed_before_send'
            ? 'failed_safe'
            : 'unknown',
      bytesSent: String(data.bytesSent),
      detail: JSON.stringify({ error: data.errorDetail, ack: data.deviceAcknowledgement }),
    },
  });
}

/** Tìm chương trình in theo token (middleware xác thực gọi). */
export async function findAgentByToken(db: Databases, credential: string) {
  return one(
    db.operations,
    'SELECT ma_id FROM buffet.tac_nhan_in WHERE ma_bam_token=$1 AND dang_hoat_dong AND thu_hoi_luc IS NULL',
    [digest(credential)],
  );
}
