/**
 * GHI CHÚ ĐỌC MÃ — src/services/ui-printing.ts
 * Vai trò: Adapter UI và print agent cho hàng đợi in.
 * Luồng: Chọn ID → kiểm tra công việc, claim/lease/quyền → gọi nghiệp vụ in hoặc ghi đối chiếu → trả công việc/tài liệu/kết quả.
 * Điểm đọc: uiPrinting.
 */
import { z } from 'zod';
import type { UIContext } from '../models/context.js';
import * as queries from '../repositories/ui-printing.repository.js';
import { check } from '../utils/errors.js';
import { obj, text, uid } from '../validators/ui.js';
import { receipt } from './context.js';
import { printing } from './printing.js';
import { page, pagination } from './ui-common.js';
export async function uiPrinting(id: string, x: UIContext): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    o = db.operations,
    pg = pagination(x);
  if (id === 'NV41')
    return page(
      x,
      (
        await queries.listCongViecInForNV41(o, [
          x.query.status ?? null,
          x.query.documentType ?? null,
          pg.limit + 1,
          pg.offset,
        ])
      ).rows,
    );
  if (id === 'NV42') {
    const job = await queries.findCongViecInForNV42(o, [p.printJobId]);
    check(job, 'Không thấy phiếu', 404);
    return {
      job,
      attempts: (await queries.listLanThuInForNV42(o, [job.id])).rows,
      resolutions: (await queries.listDoiChieuKetQuaInForNV42(o, [job.id])).rows,
    };
  }
  if (id === 'NV43') {
    const job = await queries.findCongViecInForNV43(o, [p.printJobId]);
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
        const job = await queries.findCongViecInForUpdateForNV44(c, [p.printJobId]);
        check(job, 'Không thấy phiếu', 404);
        check(
          job.status === 'unknown' ||
            (['claimed', 'sending'].includes(job.status) &&
              new Date(job.lease_expires_at).getTime() < Date.now()),
          'Phiếu còn lease hoặc chưa cần đối chiếu',
        );
        await queries.updateLanThuInForNV44(c, [job.id]);
        await queries.insertDoiChieuKetQuaInForNV44(c, [
          job.id,
          data.observedResult,
          data.reason,
          a.id,
        ]);
        return queries.updateCongViecInForNV44(c, [
          job.id,
          data.observedResult === 'printed' ? 'printed' : 'failed',
          data.observedResult === 'not_printed',
        ]);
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
        await queries.updateTacNhanInForIN01(c, [a.id]);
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
    const at = await queries.findLanThuInForUiPrinting(o, [p.attemptId]);
    check(at && at.print_agent_id === a.id, 'Không thấy lần thử của agent', 404);
    jobId = at.print_job_id;
  }
  if (id === 'IN03' || id === 'IN04' || id === 'IN05')
    return o.transaction(async (c) => {
      const execute = async () => {
        const job = await queries.findCongViecInForUpdateForNV44(c, [jobId]);
        check(job && job.claimed_by_agent_id === a.id, 'Phiếu không thuộc agent', 403);
        check(
          ['claimed', 'sending'].includes(job.status) &&
            new Date(job.lease_expires_at).getTime() > Date.now(),
          'Lease không còn hiệu lực',
        );
        const at = await queries.findLanThuInForIN03(c, [job.id, a.id]);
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
          await queries.updateCongViecInForIN04(c, [job.id]);
          return { claimId: at.id, renewed: true };
        }
        check(Number(b.attemptNo) === at.attempt_no, 'Số lần thử không khớp');
        return { attempt: at, claimId: at.id };
      };
      return id === 'IN03' ? execute() : receipt(c, x, 'ui:' + id, execute);
    });
  if (id === 'IN06' || id === 'IN07') {
    const at = await queries.findLanThuInForUiPrinting(o, [p.attemptId]);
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
