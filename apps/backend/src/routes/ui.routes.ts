// =============================================================================
// ROUTES · API giao diện (ui-v1): đường dẫn -> Controller
// -----------------------------------------------------------------------------
// Danh sách đường dẫn, phương thức, quyền và mã trả về nằm trong config/ui-catalog.json
// (mỗi API có một mã: KH = khách, NV = nhân viên, QL = quản lý...). Bảng HANDLERS dưới đây
// cho biết mã nào do Controller nào xử lý.
//
// Một yêu cầu đi qua:  ui-request (middleware) -> Controller -> Model -> View (renderUi)
// (controllers/ui.controller.ts: respond chạy hàm controller rồi chọn View JSON)
// =============================================================================
import express from 'express';
import { endpoints as legacy } from '../config/legacy-catalog.js';
import catalog from '../config/ui-catalog.json' with { type: 'json' };
import * as AuthController from '../controllers/auth.controller.js';
import * as ChatController from '../controllers/chat.controller.js';
import * as EventController from '../controllers/event.controller.js';
import * as GuestController from '../controllers/guest.controller.js';
import * as ManagerBankController from '../controllers/manager/bank.controller.js';
import * as ManagerEmployeeController from '../controllers/manager/employee.controller.js';
import * as ManagerInvoiceController from '../controllers/manager/invoice.controller.js';
import * as ManagerMenuController from '../controllers/manager/menu.controller.js';
import * as ManagerPolicyController from '../controllers/manager/policy.controller.js';
import * as ManagerReportController from '../controllers/manager/report.controller.js';
import * as ManagerTableController from '../controllers/manager/table.controller.js';
import * as PrintAgentController from '../controllers/print-agent.controller.js';
import * as PublicController from '../controllers/public.controller.js';
import * as StaffBillController from '../controllers/staff/bill.controller.js';
import * as StaffOrderController from '../controllers/staff/order.controller.js';
import * as StaffPrintController from '../controllers/staff/print.controller.js';
import * as StaffRequestController from '../controllers/staff/request.controller.js';
import * as StaffTableController from '../controllers/staff/table.controller.js';
import { respond, type UiHandler } from '../controllers/ui.controller.js';
import type { GuestWriteLimit } from '../middlewares/guest-rate-limit.js';
import { uiRequest, type UiEndpoint } from '../middlewares/ui-request.js';
import type { Databases } from '../models/db.js';

export const HANDLERS: Record<string, UiHandler> = {
  // Đăng nhập (XT)
  XT01: AuthController.staffLogin, // POST /auth/staff/sessions
  XT02: AuthController.managerLogin, // POST /auth/manager/sessions
  XT03: AuthController.staffSession, // GET /auth/staff/session
  XT04: AuthController.managerSession, // GET /auth/manager/session
  XT05: AuthController.staffLogout, // DELETE /auth/staff/session
  XT06: AuthController.managerLogout, // DELETE /auth/manager/session
  // Công khai (CC)
  CC01: PublicController.restaurant, // GET /public/restaurant
  CC02: PublicController.tableEntry, // GET /public/tables/{tableCode}/entry
  // Khách (KH)
  KH14: ChatController.messages, // GET /guest/current/chat
  KH15: ChatController.send, // POST /guest/current/chat
  KH01: GuestController.activate, // POST /guest/activations
  KH02: GuestController.current, // GET /guest/current
  KH03: GuestController.menu, // GET /guest/current/menu
  KH04: GuestController.orders, // GET /guest/current/orders
  KH05: GuestController.createOrder, // POST /guest/current/orders
  KH06: GuestController.order, // GET /guest/current/orders/{orderId}
  KH07: GuestController.cancelOrder, // POST /guest/current/orders/{orderId}/cancel
  KH08: GuestController.bill, // GET /guest/current/bill
  KH09: GuestController.paymentRequest, // GET /guest/current/payment-request
  KH10: GuestController.requestPayment, // POST /guest/current/payment-requests
  KH11: GuestController.assistanceRequest, // GET /guest/current/assistance-request
  KH12: GuestController.callStaff, // POST /guest/current/assistance-requests
  KH13: GuestController.editOrder, // PATCH /guest/current/orders/{orderId}
  // Nhân viên (NV)
  NV47: ChatController.messages, // GET /staff/visits/{visitId}/chat
  NV48: ChatController.send, // POST /staff/visits/{visitId}/chat
  NV01: StaffTableController.list, // GET /staff/tables
  NV02: StaffTableController.detail, // GET /staff/tables/{tableId}
  NV03: StaffTableController.openVisit, // POST /staff/tables/{tableId}/visits
  NV04: StaffTableController.visit, // GET /staff/visits/{visitId}
  NV05: StaffTableController.addGuests, // POST /staff/visits/{visitId}/tickets
  NV06: StaffTableController.departures, // POST /staff/visits/{visitId}/departures
  NV07: StaffTableController.correctGuests, // POST /staff/visits/{visitId}/guest-count-corrections
  NV08: StaffTableController.quoteTime, // POST /staff/visits/{visitId}/time-changes/quote
  NV09: StaffTableController.upgrade, // POST /staff/visits/{visitId}/upgrades
  NV10: StaffTableController.extend, // POST /staff/visits/{visitId}/extensions
  NV11: StaffTableController.correctTimeCharge, // POST /staff/ticket-time-charges/{chargeId}/corrections
  NV12: StaffTableController.closeVisit, // POST /staff/visits/{visitId}/close
  NV13: StaffTableController.devices, // GET /staff/visits/{visitId}/devices
  NV16: StaffTableController.revokeDevice, // POST /staff/device-sessions/{sessionId}/revocations
  NV17: StaffOrderController.list, // GET /staff/orders
  NV18: StaffOrderController.detail, // GET /staff/orders/{orderId}
  NV19: StaffOrderController.decide, // POST /staff/orders/{orderId}/decisions
  NV20: StaffOrderController.cancel, // POST /staff/orders/{orderId}/cancellations
  NV21: StaffOrderController.exclude, // POST /staff/order-items/{orderItemId}/exclusions
  NV22: StaffOrderController.availability, // GET /staff/menu/availability
  NV23: StaffOrderController.setAvailability, // PATCH /staff/menu/dishes/{dishId}/availability
  NV24: StaffOrderController.deliver, // POST /staff/order-items/{orderItemId}/deliveries
  NV25: StaffOrderController.correctDelivery, // POST /staff/deliveries/{deliveryId}/corrections
  NV26: StaffRequestController.assistance, // GET /staff/assistance-requests
  NV27: StaffRequestController.acceptAssistance, // POST /staff/assistance-requests/{requestId}/acceptance
  NV28: StaffRequestController.completeAssistance, // POST /staff/assistance-requests/{requestId}/completion
  NV29: StaffRequestController.paymentRequests, // GET /staff/payment-requests
  NV30: StaffRequestController.handlePaymentRequest, // POST /staff/payment-requests/{requestId}/handling
  NV31: StaffBillController.invoice, // GET /staff/visits/{visitId}/invoice
  NV32: StaffBillController.checkout, // POST /staff/visits/{visitId}/checkout
  NV33: StaffBillController.cancelCheckout, // POST /staff/invoices/{invoiceId}/checkout-cancellations
  NV34: StaffBillController.paperPreview, // GET /staff/invoices/{invoiceId}/paper-preview
  NV35: StaffBillController.print, // POST /staff/invoices/{invoiceId}/print-jobs
  NV36: StaffBillController.recordPayment, // POST /staff/invoices/{invoiceId}/payments
  NV37: StaffBillController.confirmPayment, // POST /staff/invoices/{invoiceId}/payment-confirmations
  NV38: StaffBillController.correctPayment, // POST /staff/payments/{paymentId}/corrections
  NV39: StaffBillController.refund, // POST /staff/payments/{paymentId}/refunds
  NV40: StaffBillController.attachment, // GET /staff/attachments/{attachmentId}/content
  NV41: StaffPrintController.jobs, // GET /staff/print-jobs
  NV42: StaffPrintController.job, // GET /staff/print-jobs/{printJobId}
  NV43: StaffPrintController.reprint, // POST /staff/print-jobs/{printJobId}/reprints
  NV44: StaffPrintController.resolve, // POST /staff/print-jobs/{printJobId}/resolutions
  NV45: StaffPrintController.validatePaper, // POST /staff/paper-reconciliations/validate
  NV46: StaffPrintController.recordPaper, // POST /staff/paper-reconciliations
  NV49: StaffTableController.updateDevice, // PATCH /staff/device-sessions/{sessionId}
  // Quản lý (QL)
  QL01: ManagerReportController.overview, // GET /manager/reports/overview
  QL02: ManagerReportController.revenue, // GET /manager/reports/revenue
  QL03: ManagerReportController.cashFlow, // GET /manager/reports/cash-flow
  QL04: ManagerReportController.guests, // GET /manager/reports/guests
  QL05: ManagerReportController.tableTimes, // GET /manager/reports/table-times
  QL06: ManagerReportController.dishWaitTimes, // GET /manager/reports/dish-wait-times
  QL07: ManagerInvoiceController.list, // GET /manager/invoices
  QL08: ManagerInvoiceController.detail, // GET /manager/invoices/{invoiceId}
  QL09: ManagerInvoiceController.visit, // GET /manager/visits/{visitId}
  QL10: ManagerInvoiceController.attachment, // GET /manager/attachments/{attachmentId}/content
  QL11: ManagerMenuController.groups, // GET /manager/menu/groups
  QL12: ManagerMenuController.createGroup, // POST /manager/menu/groups
  QL13: ManagerMenuController.updateGroup, // PATCH /manager/menu/groups/{groupId}
  QL14: ManagerMenuController.dishes, // GET /manager/menu/dishes
  QL15: ManagerMenuController.createDish, // POST /manager/menu/dishes
  QL16: ManagerMenuController.dish, // GET /manager/menu/dishes/{dishId}
  QL17: ManagerMenuController.updateDish, // PATCH /manager/menu/dishes/{dishId}
  QL18: ManagerMenuController.setImage, // PUT /manager/menu/dishes/{dishId}/image
  QL19: ManagerMenuController.removeImage, // DELETE /manager/menu/dishes/{dishId}/image
  QL20: ManagerPolicyController.list, // GET /manager/policies
  QL21: ManagerPolicyController.detail, // GET /manager/policies/{policyId}
  QL22: ManagerPolicyController.create, // POST /manager/policies
  QL23: ManagerPolicyController.update, // PATCH /manager/policies/{policyId}
  QL24: ManagerPolicyController.publish, // POST /manager/policies/{policyId}/publish
  QL25: ManagerBankController.current, // GET /manager/bank-account
  QL26: ManagerBankController.save, // PUT /manager/bank-account
  QL27: ManagerEmployeeController.list, // GET /manager/employees
  QL28: ManagerEmployeeController.create, // POST /manager/employees
  QL29: ManagerEmployeeController.update, // PATCH /manager/employees/{accountId}
  QL30: ManagerEmployeeController.resetCredentials, // POST /manager/employees/{accountId}/reset-credentials
  QL31: ManagerTableController.qr, // GET /manager/tables/{tableId}/qr
  QL32: ManagerTableController.list, // GET /manager/tables
  // Chương trình in (IN)
  IN01: PrintAgentController.heartbeat, // POST /print-agent/heartbeat
  IN02: PrintAgentController.claim, // POST /print-agent/job-claims
  IN03: PrintAgentController.document, // GET /print-agent/jobs/{printJobId}/document
  IN04: PrintAgentController.renewLease, // POST /print-agent/jobs/{printJobId}/lease-renewals
  IN05: PrintAgentController.startAttempt, // POST /print-agent/jobs/{printJobId}/attempts
  IN06: PrintAgentController.sending, // POST /print-agent/attempts/{attemptId}/sending
  IN07: PrintAgentController.result, // POST /print-agent/attempts/{attemptId}/results
  // Sự kiện / kết quả lệnh (HT)
  HT01: EventController.guestEvents, // GET /guest/events
  HT02: EventController.staffEvents, // GET /staff/events
  HT03: EventController.commandResult, // GET /guest/requests/{requestKey}
  HT04: EventController.commandResult, // GET /staff/requests/{requestKey}
  HT05: EventController.commandResult, // GET /manager/requests/{requestKey}
};

export function uiRoutes(db: Databases, checkGuestWrite: GuestWriteLimit) {
  const router = express.Router();
  router.get('/public/menu-images/:dishId', (req, res) => PublicController.menuImage(db, req, res));
  for (const endpoint of catalog.endpoints as UiEndpoint[]) {
    const method = endpoint.method.toLowerCase() as 'get' | 'post' | 'patch' | 'put' | 'delete',
      path = endpoint.path.replace('/api/v1', '').replace(/\{([^}]+)\}/g, ':$1');
    const collides = legacy.some(
      (e) =>
        e.method === method && e.path.replace(/:[^/]+/g, ':id') === path.replace(/:[^/]+/g, ':id'),
    );
    const handler = HANDLERS[endpoint.id];
    if (!handler) throw new Error('Chưa có controller cho ' + endpoint.id);
    router[method](
      path,
      uiRequest(db, endpoint, checkGuestWrite, collides),
      respond(handler, endpoint.successStatus),
    );
  }
  return router;
}
