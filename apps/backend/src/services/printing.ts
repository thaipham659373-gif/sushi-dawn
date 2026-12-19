/**
 * GHI CHÚ ĐỌC MÃ — src/services/printing.ts
 * Vai trò: Nghiệp vụ máy in, agent, công việc in và chuyển print outbox.
 * Luồng: Quản lý máy/agent → claim công việc theo lease → ghi sending/result hoặc xử lý in lại; worker chuyển outbox với ID giữ nguyên.
 * Điểm đọc: dispatchOutbox, printing.
 */
import type { Context } from '../models/context.js';
import type { Databases } from '../models/database.js';
import * as queries from '../repositories/printing.repository.js';
import { check } from '../utils/errors.js';
import { digest, token } from '../utils/security.js';
import { receipt } from './context.js';
export async function dispatchOutbox(db: Databases) {
  return db.finance.transaction(async (fc) => {
    const events = (await queries.listHangDoiChuyenInForUpdateForDispatchOutbox(fc)).rows;
    for (const e of events) {
      await queries.insertCongViecInForDispatchOutbox(db.operations, [
        e.id,
        e.invoice_id,
        e.invoice_revision,
        e.printer_id,
        e.document_type,
        JSON.stringify(e.document_snapshot),
        e.requested_by,
      ]);
      await queries.updateHangDoiChuyenInForDispatchOutbox(fc, [e.id]);
    }
    return { delivered: events.length };
  });
}
export async function printing(op: string, x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  if (op === 'printers')
    return (await queries.listMayInForPrinters(o, [x.query.limit, x.query.offset])).rows;
  if (op === 'jobs')
    return (await queries.listCongViecInForJobs(o, [x.query.limit, x.query.offset])).rows;
  if (op === 'dispatch') return dispatchOutbox(db);
  return o.transaction((c) =>
    receipt(c, x, op, async () => {
      if (op === 'createPrinter') return queries.insertMayInForCreatePrinter(c, [b.code, b.name]);
      if (op === 'createAgent') {
        const raw = token();
        const row = await queries.insertTacNhanInForCreateAgent(c, [b.name, digest(raw)]);
        return { ...row, token: raw };
      }
      if (op === 'revokeAgent') {
        const row = await queries.updateTacNhanInForRevokeAgent(c, [p.agentId]);
        check(row, 'Không thấy agent', 404);
        return row;
      }
      if (op === 'claim') {
        // Expired claims are unknown, never silently printed again.
        const expired = (await queries.updateCongViecInForClaim(c)).rows;
        for (const e of expired) await queries.updateLanThuInForClaim(c, [e.id]);
        const job = await queries.findCongViecInForUpdateForClaim(c, [b.printerIds ?? null]);
        if (!job) return { job: null };
        await queries.updateCongViecInForClaim2(c, [job.id, a.id]);
        const attempt = await queries.insertLanThuInForClaim(c, [job.id, a.id]);
        await queries.updateTacNhanInForClaim(c, [a.id]);
        const current = (await queries.findCongViecInForClaim(c, [job.id]))!;
        return { job: current, attempt };
      }
      const job = await queries.findCongViecInForUpdateForPrinting(c, [p.jobId]);
      check(job, 'Không thấy phiếu in', 404);
      if (op === 'reprint') {
        check(
          ['printed', 'unknown', 'failed'].includes(job.status),
          'Phiếu chưa kết thúc, không in lại',
        );
        return queries.insertCongViecInForReprint(c, [
          job.order_id,
          job.invoice_id,
          job.invoice_revision,
          job.printer_id,
          job.document_type,
          JSON.stringify(job.document_snapshot),
          a.id,
          job.id,
          b.reason,
        ]);
      }
      check(job.claimed_by_agent_id === a.id, 'Phiếu thuộc agent khác', 403);
      check(
        new Date(job.lease_expires_at).getTime() > Date.now(),
        'Lease đã hết, cần nhân viên kiểm tra',
      );
      if (op === 'sending') {
        check(job.status === 'claimed', 'Phiếu không ở trạng thái claimed');
        await queries.updateCongViecInForSending(c, [job.id]);
        await queries.updateLanThuInForSending(c, [job.id]);
        return { id: job.id, status: 'sending' };
      }
      check(['claimed', 'sending'].includes(job.status), 'Phiếu không ở trạng thái đang in');
      if (b.status === 'printed')
        check(job.status === 'sending', 'Cần xác nhận sending trước khi printed');
      if (b.status === 'failed_safe')
        check(BigInt(b.bytesSent) === 0n, 'failed_safe chỉ khi chắc chắn chưa gửi byte nào', 400);
      const status = b.status === 'failed_safe' ? 'failed' : b.status;
      await queries.updateCongViecInForPrinting(c, [job.id, status, b.status === 'failed_safe']);
      await queries.updateLanThuInForPrinting(c, [
        job.id,
        b.status,
        b.bytesSent,
        JSON.stringify({ detail: b.detail ?? null }),
      ]);
      return { id: job.id, status };
    }),
  );
}
