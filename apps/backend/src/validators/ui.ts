// =============================================================================
// KIỂM TRA DỮ LIỆU · Quy tắc dùng chung cho API giao diện (ui-v1)
// -----------------------------------------------------------------------------
// UUID, số tiền, chuỗi, tham số trang... Model và middleware dùng các schema này để parse
// dữ liệu; sai thì trả lỗi 400 có danh sách trường sai.
// =============================================================================
import { z } from 'zod';
export const uid = z.string().uuid(),
  text = z.string().trim().min(1).max(1000),
  amount = z.string().regex(/^\d{1,15}$/),
  count = z.number().int().min(0).max(1000);
export const obj = <T extends z.ZodRawShape>(shape: T) => z.object(shape).strict();
export const reason = obj({ reason: text });
export const noBody = obj({});
export const timeBody = obj({
  kind: z.enum(['upgrade', 'extension']).optional(),
  extensionMinutes: z.union([z.literal(30), z.literal(60)]).optional(),
  continuingTicketIds: z.array(uid).min(1),
  reason: text.optional(),
});
export const uiQuery = obj({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().max(2000).optional(),
  search: z.string().max(200).optional(),
  q: z.string().max(200).optional(),
  groupId: uid.optional(),
  active: z.enum(['true', 'false']).optional(),
  available: z.enum(['true', 'false']).optional(),
  status: z.string().max(40).optional(),
  state: z.string().max(40).optional(),
  sort: z.enum(['receivedAt asc', 'receivedAt desc']).optional(),
  visitId: uid.optional(),
  deviceSessionId: uid.optional(),
  k: z.string().max(2048).optional(),
  documentType: z.string().max(40).optional(),
  checkoutRevision: z.coerce.number().int().positive().optional(),
  fromBusinessDate: z.string().date().optional(),
  toBusinessDate: z.string().date().optional(),
  groupBy: z.enum(['day', 'month', 'year']).optional(),
  invoiceCode: z.string().max(100).optional(),
  operation: z
    .string()
    .regex(/^(CC|XT|KH|NV|QL|IN|HT)\d{2}$/)
    .optional(),
});
