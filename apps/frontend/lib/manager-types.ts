// Kiểu dữ liệu của app quản lý (/quan-ly), theo API ui-v1 (XT02/XT04/XT06, QL...).

export type ManagerAccount = {
  id: string;
  displayName: string;
  role: 'manager';
};

/** XT02 / XT04: phiên quản lý (cookie HttpOnly `sd_manager`) + csrfToken cho lệnh ghi. */
export type ManagerSessionInfo = {
  account: ManagerAccount;
  session: { expiresAt: string };
  csrfToken: string;
};

/** Tài khoản nhận chuyển khoản đang dùng (QL25). Chỉ quản lý xem được; web khách không nhận dữ liệu này. */
export type BankAccount = {
  id: string;
  bankName: string;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  active: boolean;
  createdAt: string;
};

/** QL25 trả cả ETag: sửa lần sau phải gửi lại trong If-Match (lần đầu gửi If-None-Match: *). */
export type BankConfig = { bankAccount: BankAccount | null; etag: string | null };

export type Page<T> = { items: T[]; nextCursor: string | null };

/** QL27: tài khoản nhân viên. `etag` dùng cho If-Match khi sửa tên / khóa / mở (QL29). */
export type Employee = {
  id: string;
  username: string;
  displayName: string;
  role: 'staff';
  active: boolean;
  createdAt: string;
  updatedAt: string;
  etag: string;
};

/** QL32: bàn ăn (gồm cả bàn ngừng dùng), sắp theo mã. */
export type DiningTable = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  hasOpenVisit: boolean;
};

/** QL31: link cố định in trên QR dán ở bàn. */
export type TableQr = { tableCode: string; url: string };

/** QL11: nhóm món (gồm cả nhóm đã lưu trữ). `etag` dùng cho If-Match khi sửa (QL13). */
export type MenuGroup = {
  id: string;
  name: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  etag?: string;
};

/** QL14 / QL16: món. `available` (Còn/Hết) chỉ xem — nhân viên cập nhật theo bếp. */
export type Dish = {
  id: string;
  menuGroupId: string;
  name: string;
  description: string | null;
  portionUnit: string;
  portionSpec: string;
  contentVersion: string;
  available: boolean;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  groupName?: string;
  imageUrl: string | null;
};

/** QL16: món + ETag cho QL17/QL18/QL19. */
export type DishDetail = { dish: Dish; etag: string };

export type PolicyStatus = 'draft' | 'published' | 'retired';

/** QL20: phiên bản chính sách giá. Chỉ bản nháp sửa được; bản đã công bố giữ nguyên để đối chiếu bill. */
export type Policy = {
  id: string;
  versionCode: string;
  name: string;
  status: PolicyStatus;
  childUnderAge: number;
  childPayPercent: number;
  effectiveAt: string;
  publishedAt: string | null;
  createdAt: string;
};

export type PolicyRate = {
  id: string;
  rateKind: 'package' | 'extension';
  durationMinutes: number;
  ageCategory: 'adult' | 'child';
  amountVnd: string;
};

/** Đợt ưu đãi ngày lễ: từ `minimumParticipants` người miễn `freeTicketCount` vé thấp nhất (cố định 4 / 1). */
export type PolicyPromotion = {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  minimumParticipants: number;
  freeTicketCount: number;
};

/** QL21: chính sách đầy đủ + ETag cho QL23 / QL24. */
export type PolicyDetail = {
  policy: Policy & { rates: PolicyRate[]; promotions: PolicyPromotion[] };
  etag: string;
};

/** QL07: một bill (đã chốt). `checkout` = chưa thu đủ, `paid` = đã thu đủ. */
export type InvoiceSummary = {
  id: string;
  visitId: string;
  invoiceCode: string;
  status: string;
  totalDueVnd: string;
  paidInFullAt: string | null;
  createdAt: string;
};

export type InvoicePayment = {
  id: string;
  method: 'cash' | 'bank_transfer';
  receivedAmountVnd: string;
  cashChangeVnd: string;
  appliedAmountVnd: string;
  actualReceivedAt: string;
};

/** Sửa một khoản thu (NV38): giữ số trước / sau, lý do, người sửa. */
export type InvoiceCorrection = {
  id: string;
  paymentId: string;
  method: string;
  correctionNo: number;
  receivedBeforeVnd: string;
  receivedAfterVnd: string;
  changeBeforeVnd: string;
  changeAfterVnd: string;
  appliedBeforeVnd: string;
  appliedAfterVnd: string;
  reason: string;
  staffId: string;
  recordedAt: string;
};

export type InvoiceRefund = {
  id: string;
  paymentId: string;
  method: 'cash' | 'bank_transfer';
  refundKind: 'overpayment' | 'sale_reduction';
  amountVnd: string;
  reason: string;
  bankTransactionReference: string | null;
  actualRefundedAt: string;
  refundedBy: string;
  recordedAt: string;
};

/** Ảnh chứng từ: nội dung đọc qua QL10, không có đường dẫn lưu trữ riêng. */
export type InvoiceAttachment = {
  id: string;
  paymentId: string | null;
  refundId: string | null;
  mediaType: string;
  byteSize: string;
  uploadedAt: string;
};

/** QL08: bill + khoản thu, sửa, hoàn, chứng từ. */
export type InvoiceDetail = {
  bill: {
    id: string;
    visitId: string;
    status: string;
    invoiceCode: string;
    totalDueVnd: string;
    paidInFullAt: string | null;
    remainingVnd: string;
    guestInfo?: { name?: string; phoneNumber?: string; count?: number };
    items: { itemKind: string; description: string; amountVnd: string; quantity?: number }[];
    payments: InvoicePayment[];
  };
  refunds: InvoiceRefund[];
  corrections: InvoiceCorrection[];
  attachments: InvoiceAttachment[];
};

/** QL09: lịch sử một lượt (chỉ xem). */
export type VisitHistory = {
  visit: {
    id: string;
    diningTableId: string;
    status: string;
    currentPackageMinutes: number;
    openedAt: string;
    orderDeadline: string;
    closedAt: string | null;
    holidayEligibleAtOpen: boolean;
    recordOrigin: string;
    policySnapshot?: { name?: string };
  };
  tickets: {
    id: string;
    ticketNo: number;
    ageCategory: 'adult' | 'child';
    initialPackageMinutes: number;
    joinedAt: string;
    departedAt: string | null;
    invalidatedAt: string | null;
  }[];
  timeChanges: {
    id: string;
    changeKind: 'upgrade' | 'extension';
    addedMinutes: number;
    packageBefore: number;
    packageAfter: number;
    deadlineBefore: string;
    deadlineAfter: string;
    confirmedAt: string;
    staffId: string;
    reason: string | null;
  }[];
  orders?: {
    id: string;
    status: string;
    receivedAt: string;
    completedAt: string | null;
    cancelledAt: string | null;
    items: {
      id: string;
      dishNameSnapshot: string;
      portionSpecSnapshot: string;
      requestedQuantity: number;
      approvedQuantity: number | null;
      served: number;
      excludedAfter: number;
    }[];
  }[];
};

/** QL01: số liệu tổng quan trong kỳ (ngày kinh doanh 09:00 → 09:00). */
export type ReportOverview = {
  revenueVnd: string;
  cashInVnd: string;
  cashOutVnd: string;
  visits: number;
  guests: number;
};

/** QL02: doanh thu theo kỳ (`period` = YYYY-MM-DD | YYYY-MM | YYYY). */
export type RevenueRow = { period: string; revenueVnd: string; cashInVnd: string; cashOutVnd: string };

/** QL03: một dòng tiền: khoản thu (`payment`) hoặc hoàn (`overpayment` | `sale_reduction`). */
export type CashMovement = {
  id: string;
  invoiceId: string;
  method: 'cash' | 'bank_transfer';
  occurredAt: string;
  kind: 'payment' | 'overpayment' | 'sale_reduction';
  receivedVnd: string;
  cashChangeVnd: string;
  appliedVnd: string;
  incomingVnd: string;
  outgoingVnd: string;
};

/** QL04: khách theo kỳ (`day` = YYYY-MM-DD | YYYY-MM | YYYY). */
export type GuestRow = {
  day: string;
  visits: number;
  participants: number;
  adults: number;
  children: number;
};

/** QL05: một lượt: mở → đóng thực tế (`tableSeconds` null nếu chưa đóng). */
export type TableTimeRow = {
  id: string;
  diningTableId: string;
  openedAt: string;
  closedAt: string | null;
  tableSeconds: number | null;
  participants: number;
};

/** QL06: một dòng món của đơn: chờ từ nhận đơn đến lần giao cuối của phần thực giao. */
export type DishWaitRow = {
  itemId: string;
  visitId: string;
  dishNameSnapshot: string;
  requestedQuantity: number;
  approvedQuantity: number | null;
  servedQuantity: number;
  excludedQuantity: number;
  waitSeconds: number | null;
};
