import { z } from 'zod';
import type { UIContext } from './ui-common.js';
import { pagination, page } from './ui-common.js';
import { one } from '../repositories/database.js';
import { receipt } from './context.js';
import { printing } from './printing.js';
import { check } from '../utils/errors.js';
import { obj, uid, text } from '../validators/ui.js';
export async function uiPrinting(id: string, x: UIContext): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    o = db.operations,
    pg = pagination(x);
  if (id === 'NV41')
    return page(
      x,
      (
        await o.query(
          'SELECT ma_id,don_goi_mon_id,hoa_don_id,phien_ban_hoa_don,loai_tai_lieu,trang_thai,tao_luc,ket_thuc_luc,du_dieu_kien_thu_lai,la_in_lai FROM buffet.cong_viec_in WHERE ($1::text IS NULL OR trang_thai=$1) AND ($2::text IS NULL OR loai_tai_lieu=$2) ORDER BY tao_luc DESC,ma_id LIMIT $3 OFFSET $4',
          [x.query.status ?? null, x.query.documentType ?? null, pg.limit + 1, pg.offset],
        )
      ).rows,
    );
  if (id === 'NV42') {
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
  if (id === 'NV43') {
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
  if (id === 'NV44')
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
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
  if (id === 'IN01')
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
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
  if (id === 'IN02') {
    const data = obj({
      printerIds: z.array(uid).min(1),
      waitSeconds: z.number().int().min(0).max(20).optional(),
    }).parse(b);
    const result = await printing('claim', { ...x, body: { printerIds: data.printerIds } });
    return { ...result, job: result.job ? { ...result.job, claimId: result.attempt.id } : null };
  }
  let jobId = p.printJobId;
  if (p.attemptId) {
    const at = await one(o, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', [p.attemptId]);
    check(at && at.print_agent_id === a.id, 'Không thấy lần thử của agent', 404);
    jobId = at.print_job_id;
  }
  if (id === 'IN03' || id === 'IN04' || id === 'IN05')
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
        if (id === 'IN03')
          return {
            jobId: job.id,
            document: job.document_snapshot,
            documentType: job.document_type,
          };
        check(b.claimId === at.id, 'Claim cũ hoặc thuộc agent khác', 409, 'STALE_CLAIM');
        if (id === 'IN04') {
          check(job.status === 'claimed', 'Chỉ gia hạn khi chưa sending');
          await c.query(
            "UPDATE buffet.cong_viec_in SET het_han_nhan_viec_luc=clock_timestamp()+interval '2 minutes' WHERE ma_id=$1",
            [job.id],
          );
          return { claimId: at.id, renewed: true };
        }
        check(Number(b.attemptNo) === at.attempt_no, 'Số lần thử không khớp');
        return { attempt: at, claimId: at.id };
      };
      return id === 'IN03' ? execute() : receipt(c, x, 'ui:' + id, execute);
    });
  if (id === 'IN06' || id === 'IN07') {
    const at = await one(o, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', [p.attemptId]);
    check(
      at && at.print_agent_id === a.id && b.claimId === at.id,
      'Claim không khớp',
      409,
      'STALE_CLAIM',
    );
    const params = { jobId: at.print_job_id };
    if (id === 'IN06') return printing('sending', { ...x, params, body: {} });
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
  throw new Error('Unhandled printing contract ' + id);
}
