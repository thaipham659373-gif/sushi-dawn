// =============================================================================
// MODEL · In phiếu và đối chiếu phiếu giấy.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions, type Command } from '@/models/api';
import type { Page, PrintJob, PrintJobDetail, Validation } from '@/models/types/staff';

/** NV45 · Kiểm tra nghiệp vụ ghi trên phiếu giấy. */
export const validatePaper = (options?: ApiOptions) =>
  api<Validation>('POST', `/staff/paper-reconciliations/validate`, options);

/** NV46 · Ghi nghiệp vụ đã đối chiếu giấy. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const recordPaper = (body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/paper-reconciliations`,
  body,
});

/** NV41 · Hàng đợi in (trang đầu). */
export const printJobs = (options?: ApiOptions) =>
  api<Page<PrintJob>>('GET', `/staff/print-jobs?limit=100`, options);

/** NV41 · Trang tiếp theo của hàng đợi in. */
export const printJobsAfter = (cursor: string, options?: ApiOptions) =>
  api<Page<PrintJob>>('GET', `/staff/print-jobs?limit=100&cursor=${encodeURIComponent(cursor)}`, options);

/** NV42 · Chi tiết việc in. */
export const printJobDetail = (jobId: string, options?: ApiOptions) =>
  api<PrintJobDetail>('GET', `/staff/print-jobs/${jobId}`, options);

/** NV44 · Ghi kết quả kiểm tra giấy. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const resolvePrintJob = (jobId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/print-jobs/${jobId}/resolutions`,
  body,
});

/** NV43 · In lại. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const reprint = (jobId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/print-jobs/${jobId}/reprints`,
  body,
});

/** NV41 · Việc in chưa rõ kết quả. */
export const uncertainPrintJobs = (options?: ApiOptions) =>
  api<Page<unknown>>('GET', `/staff/print-jobs?status=unknown&limit=100`, options);
