// =============================================================================
// MODEL · Bảng thao tác nghiệp vụ theo tên
// -----------------------------------------------------------------------------
// API cũ (Bearer token, config/legacy-catalog.ts) gọi nghiệp vụ theo tên thao tác, ví dụ 'openVisit'.
// Bảng dưới đây nối tên đó với hàm Model tương ứng. API giao diện mới cũng dùng lại các hàm này
// qua runOperation / runManagement / runFinance (kèm kiểm tra dữ liệu như bản cũ).
// =============================================================================
import { z } from 'zod';
import { schemas } from '../../validators/schemas.js';
import { uid } from '../../validators/ui.js';
import * as AccountModel from '../account.model.js';
import * as BankAccountModel from '../bank-account.model.js';
import * as DeviceModel from '../device.model.js';
import * as InvoiceModel from '../invoice.model.js';
import * as MenuModel from '../menu.model.js';
import * as OrderModel from '../order.model.js';
import * as PaymentModel from '../payment.model.js';
import * as PolicyModel from '../policy.model.js';
import * as PrintModel from '../print.model.js';
import * as ReportModel from '../report.model.js';
import * as RequestModel from '../request.model.js';
import * as TableModel from '../table.model.js';
import * as TicketModel from '../ticket.model.js';
import * as VisitModel from '../visit.model.js';
import type { Context, UIContext } from './context.js';
import { pagination } from './context.js';

type Action = (x: Context) => Promise<any>;
type Service = 'operations' | 'finance' | 'management' | 'printing' | 'reports';

/** Tạo bảng khi cần (tránh vòng import giữa các model lúc khởi động). */
function table(): Record<Service, Record<string, Action>> {
  return {
    operations: {
      tables: TableModel.listWithOpenVisit,
      createTable: TableModel.create,
      tableStatus: TableModel.setActive,
      visits: VisitModel.list,
      visit: VisitModel.find,
      history: VisitModel.history,
      openVisit: VisitModel.open,
      extend: VisitModel.extend,
      upgrade: VisitModel.upgrade,
      closeVisit: VisitModel.close,
      tickets: TicketModel.list,
      addGuests: TicketModel.addGuests,
      depart: TicketModel.depart,
      correctTicket: TicketModel.correctAge,
      invalidateTicket: TicketModel.invalidate,
      devices: DeviceModel.list,
      revokeDevice: DeviceModel.revoke,
      orders: OrderModel.listByVisit,
      createOrder: OrderModel.create,
      cancelOrder: OrderModel.cancelByGuest,
      approve: OrderModel.approve,
      serve: OrderModel.serve,
      exclude: OrderModel.exclude,
      correctServing: OrderModel.correctServing,
      paymentRequests: RequestModel.paymentRequestsOfVisit,
      handlePaymentRequest: RequestModel.handlePaymentRequestOfVisit,
      requestPayment: RequestModel.requestPayment,
    },
    finance: {
      bill: InvoiceModel.billOfVisit,
      invoices: InvoiceModel.list,
      attachments: InvoiceModel.attachments,
      checkout: InvoiceModel.checkout,
      cancelCheckout: InvoiceModel.cancelCheckout,
      provisional: InvoiceModel.printProvisional,
      paidBill: InvoiceModel.printPaidBill,
      recordPayment: PaymentModel.record,
      confirmPayment: PaymentModel.confirm,
      correctPayment: PaymentModel.correct,
      refund: PaymentModel.refund,
      banks: BankAccountModel.list,
      createBank: BankAccountModel.create,
    },
    management: {
      login: AccountModel.login,
      me: AccountModel.me,
      logout: AccountModel.logout,
      accounts: AccountModel.list,
      createAccount: AccountModel.create,
      accountStatus: AccountModel.setActive,
      password: AccountModel.resetPassword,
      groups: MenuModel.listGroups,
      createGroup: MenuModel.createGroup,
      updateGroup: MenuModel.updateGroup,
      dishes: MenuModel.listDishes,
      menu: MenuModel.menuOfVisit,
      createDish: MenuModel.createDish,
      updateDish: MenuModel.updateDish,
      availability: MenuModel.setAvailability,
      policies: PolicyModel.list,
      createPolicy: PolicyModel.create,
      publishPolicy: PolicyModel.publish,
    },
    printing: {
      printers: PrintModel.listPrinters,
      createPrinter: PrintModel.createPrinter,
      createAgent: PrintModel.createAgent,
      revokeAgent: PrintModel.revokeAgent,
      jobs: PrintModel.listJobs,
      dispatch: PrintModel.dispatch,
      reprint: PrintModel.reprint,
      claim: PrintModel.claim,
      sending: PrintModel.markSending,
      printResult: PrintModel.recordResult,
    },
    reports: {
      revenue: ReportModel.revenue,
      visitReport: ReportModel.visits,
      waitReport: ReportModel.dishWaits,
      cashFlow: ReportModel.cashFlow,
      guestReport: ReportModel.guests,
    },
  };
}

/** Tìm hàm Model theo (nhóm, tên thao tác). */
export function action(service: Service, name: string): Action | undefined {
  return table()[service][name];
}

function dispatch(service: Service, label: string) {
  return (op: string, x: Context): Promise<any> => {
    const fn = action(service, op);
    if (!fn) throw new Error(`Unknown ${label} ${op}`);
    return fn(x);
  };
}
/** Chạy thao tác vận hành (bàn, lượt, vé, đơn) theo tên. */
export const operations = dispatch('operations', 'operations action');
/** Chạy thao tác tài chính (bill, khoản thu) theo tên. */
export const finance = dispatch('finance', 'finance operation');
/** Chạy thao tác quản trị (tài khoản, thực đơn, chính sách) theo tên. */
export const management = dispatch('management', 'management operation');
/** Chạy thao tác in theo tên. */
export const printing = dispatch('printing', 'printing operation');
/** Chạy báo cáo theo tên. */
export const reports = dispatch('reports', 'reports operation');

/** Như operations(), kèm kiểm tra dữ liệu gửi lên cho từng thao tác và phân trang. */
export function runOperation(x: UIContext, op: string, body: any = x.body, params: any = x.params) {
  const pg = pagination(x);
  const validators: Record<string, z.ZodTypeAny> = {
    openVisit: schemas.open,
    addGuests: schemas.guests,
    depart: schemas.depart,
    closeVisit: schemas.close,
    revokeDevice: schemas.reason,
    createOrder: schemas.order,
    cancelOrder: schemas.reason,
    approve: schemas.approve.extend({ soldOutDishIds: z.array(uid).optional() }),
    serve: schemas.quantity.extend({
      servedAt: z.string().datetime({ offset: true }).optional(),
    }),
    exclude: schemas.exclude.extend({ markDishUnavailable: z.boolean().optional() }),
    correctServing: schemas.servingCorrection.extend({
      expectedQuantityBefore: z.number().int().min(0).optional(),
    }),
  };
  return operations(op, {
    ...x,
    body: validators[op] ? validators[op]!.parse(body) : body,
    params,
    query: { ...x.query, limit: pg.limit + 1, offset: pg.offset },
  });
}

/** Như management(), kèm phân trang. */
export function runManagement(
  x: UIContext,
  op: string,
  body: any = x.body,
  params: any = x.params,
) {
  const pg = pagination(x);
  return management(op, {
    ...x,
    body,
    params,
    query: { ...x.query, limit: pg.limit + 1, offset: pg.offset },
  });
}

/** Như finance(), kèm mã phiếu giấy (paperReference) nếu có. */
export function runFinance(x: UIContext, op: string, body: any = x.body, params: any = x.params) {
  return finance(op, {
    ...x,
    body: {
      ...body,
      ...(x.query.paperReference ? { paperReference: x.query.paperReference } : {}),
    },
    params,
  });
}
