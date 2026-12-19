// =============================================================================
// KIỂM TRA DỮ LIỆU · Schema Zod cho dữ liệu gửi lên API cũ
// -----------------------------------------------------------------------------
// Khai báo kiểu và giới hạn từng trường -> middlewares/legacy-request.ts chọn schema theo endpoint
// -> parse: dữ liệu hợp lệ được chuẩn hóa, sai thì ném lỗi 400 trước khi tới Controller.
// =============================================================================
import { z } from 'zod';
const text = z.string().trim().min(1).max(500),
  id = z.string().uuid();
const amount = z
  .string()
  .regex(/^\d{1,15}$/)
  .refine((v) => BigInt(v) > 0n, 'Phải lớn hơn 0');
const count = z.number().int().min(0).max(1000),
  reason = text;
const counts = { adultCount: count, childCount: count };
const evidence = z
  .object({
    base64: z.string().min(1).max(7_000_000),
    mediaType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  })
  .strict();
export const schemas = {
  empty: z.object({}).strict(),
  login: z
    .object({ username: z.string().trim().min(3).max(80), password: z.string().min(1).max(256) })
    .strict(),
  account: z
    .object({
      username: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9_.-]{3,80}$/),
      displayName: text,
      password: z.string().min(12).max(256),
      role: z.enum(['staff', 'manager']),
    })
    .strict(),
  accountStatus: z.object({ active: z.boolean() }).strict(),
  password: z.object({ password: z.string().min(12).max(256) }).strict(),
  group: z
    .object({
      name: text,
      sortOrder: z.number().int().min(0).default(0),
      active: z.boolean().default(true),
    })
    .strict(),
  dish: z
    .object({
      groupId: id,
      name: text,
      description: z.string().max(2000).nullable().default(null),
      portionSpec: text,
      imageStorageKey: text.nullable().default(null),
      sortOrder: z.number().int().min(0).default(0),
      active: z.boolean().default(true),
    })
    .strict(),
  availability: z.object({ available: z.boolean() }).strict(),
  policy: z
    .object({
      versionCode: text,
      name: text,
      effectiveAt: z.string().datetime({ offset: true }),
      childUnderAge: z.number().int().min(0).max(17).default(12),
      childPayPercent: z.number().int().min(0).max(100).default(70),
      rates: z
        .array(
          z
            .object({
              kind: z.enum(['package', 'extension']),
              minutes: z.number().int(),
              age: z.enum(['adult', 'child']),
              amount: z.string().regex(/^\d{1,15}$/),
            })
            .strict(),
        )
        .length(8),
      promotions: z
        .array(
          z
            .object({
              name: text,
              startsAt: z.string().datetime({ offset: true }),
              endsAt: z.string().datetime({ offset: true }),
            })
            .strict(),
        )
        .max(100)
        .default([]),
    })
    .strict(),
  table: z.object({ code: text, label: text }).strict(),
  tableStatus: z.object({ active: z.boolean() }).strict(),
  open: z
    .object({ ...counts, packageMinutes: z.union([z.literal(60), z.literal(90)]) })
    .strict()
    .refine((b) => b.adultCount + b.childCount > 0, 'Phải có khách'),
  guests: z
    .object(counts)
    .strict()
    .refine((b) => b.adultCount + b.childCount > 0, 'Phải có khách'),
  depart: z.object({ ticketIds: z.array(id).min(1).max(1000) }).strict(),
  correction: z.object({ ageCategory: z.enum(['adult', 'child']), reason }).strict(),
  time: z
    .object({ minutes: z.union([z.literal(30), z.literal(60)]), reason: text.optional() })
    .strict(),
  reason: z.object({ reason }).strict(),
  close: z.object({ guestsLeft: z.literal(true) }).strict(),
  order: z
    .object({
      note: z.string().max(1000).default(''),
      items: z
        .array(
          z
            .object({
              dishId: id,
              quantity: z.number().int().min(1).max(2147483647),
              contentVersion: z.string().regex(/^\d+$/),
              note: z.string().max(500).default(''),
            })
            .strict(),
        )
        .min(1)
        .max(500),
    })
    .strict(),
  approve: z
    .object({
      items: z
        .array(
          z
            .object({
              itemId: id,
              quantity: z.number().int().min(0).max(2147483647),
              reason: text.optional(),
            })
            .strict(),
        )
        .min(1)
        .max(500),
    })
    .strict(),
  quantity: z.object({ quantity: z.number().int().positive().max(2147483647) }).strict(),
  exclude: z.object({ quantity: z.number().int().positive().max(2147483647), reason }).strict(),
  servingCorrection: z
    .object({ quantity: z.number().int().min(0).max(2147483647), reason })
    .strict(),
  bank: z
    .object({ bankName: text, accountNumber: z.string().regex(/^\d{6,30}$/), accountHolder: text })
    .strict(),
  checkout: z
    .object({ method: z.enum(['cash', 'bank_transfer']), bankAccountId: id.optional() })
    .strict(),
  payment: z
    .object({
      receivedAmount: amount,
      verified: z.literal(true),
      bankReference: text.optional(),
      evidence: evidence.optional(),
    })
    .strict(),
  refund: z
    .object({
      kind: z.enum(['sale_reduction', 'excess_change']),
      amount,
      reason,
      bankReference: text.optional(),
      evidence: evidence.optional(),
    })
    .strict(),
  paymentCorrection: z.object({ receivedAmount: amount, reason }).strict(),
  printer: z.object({ code: text, name: text }).strict(),
  agent: z.object({ name: text }).strict(),
  print: z.object({ printerId: id }).strict(),
  reprint: z.object({ reason }).strict(),
  printResult: z
    .object({
      status: z.enum(['printed', 'failed_safe', 'unknown']),
      bytesSent: z.string().regex(/^\d{1,15}$/),
      detail: z.string().max(1000).optional(),
    })
    .strict(),
};
export type SchemaName = keyof typeof schemas;
export const uuid = id;
export const listQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .strict();
