// Kiểu dữ liệu web nhân viên, đặt theo phản hồi thật của backend (đã camelCase).
// Tiền là chuỗi số nguyên VND ("300000"); giờ là chuỗi ISO.

export type StaffAccount = {
  id: string;
  username?: string;
  displayName: string;
  role: 'staff';
};

/** XT01 (đăng nhập) và XT03 (kiểm tra phiên). */
export type StaffSessionInfo = {
  account: StaffAccount;
  session: { expiresAt: string };
  csrfToken: string;
};

/** empty: trống · serving: đang phục vụ · expired: hết giờ gọi món · checkout: đã chốt bill · paid: đã thu đủ. */
export type TableState = 'empty' | 'serving' | 'expired' | 'checkout' | 'paid';

/** Một dòng của NV01 (GET /staff/tables), cũng là dữ liệu sự kiện `state` của HT02. */
export type StaffTable = {
  id: string;
  code: string;
  label: string;
  active: boolean;
  visitId: string | null;
  orderDeadline: string | null;
  openedAt: string | null;
  currentPackageMinutes: number | null;
  pendingOrders: number;
  assistanceRequests: number;
  paymentRequests: number;
  /** Số vé còn hiệu lực (kể cả người đã rời). */
  participants: number;
  /** Số khách còn ngồi. */
  remainingGuests: number;
  deviceCount: number;
  hasNewGuestMessage: boolean;
  chatLastMessageAt: string | null;
  /** Số phần đã duyệt nhưng chưa giao. */
  remainingPortions: number;
  state: TableState;
};

export type Page<T> = { items: T[]; nextCursor: string | null };

/** NV26: khách bấm "Gọi nhân viên". */
export type AssistanceRequest = {
  id: string;
  visitId: string;
  deviceSessionId: string | null;
  status: 'pending' | 'accepted' | 'completed';
  createdAt: string;
  /** Backend hiện trả tên cột tiếng Việt cho giờ tiếp nhận. */
  acceptedAt?: string | null;
  tiepNhanLuc?: string | null;
  completedAt: string | null;
  note: string | null;
  guestName: string | null;
  phoneNumber: string | null;
};

export type PolicyRate = {
  id?: string;
  rateKind: 'package' | 'extension' | 'upgrade';
  ageCategory: 'adult' | 'child';
  durationMinutes: number;
  amountVnd: string;
};

/** CC01: giá gói đang áp dụng (dùng để tạm tính khi mở lượt). */
export type PublicRestaurant = {
  restaurant: { name: string; openingHours: string };
  packages: PolicyRate[];
  promotionTerms: unknown[];
};

export type Ticket = {
  id: string;
  ticketNo: number;
  ageCategory: 'adult' | 'child';
  initialPackageMinutes: number;
  initialAmountVnd: string;
  joinedAt: string;
  departedAt: string | null;
  invalidatedAt: string | null;
};

export type Visit = {
  id: string;
  diningTableId: string;
  status: 'open' | 'closed';
  currentPackageMinutes: number;
  openedAt: string;
  orderDeadline: string;
  closedAt: string | null;
  holidayEligibleAtOpen?: boolean;
  policySnapshot?: {
    name: string;
    childPayPercent?: number;
    childUnderAge?: number;
    rates: PolicyRate[];
  };
};

/** NV04: chi tiết lượt. */
export type TimeChange = {
  id: string;
  changeKind: 'upgrade' | 'extension';
  addedMinutes: number;
  packageBefore: number;
  packageAfter: number;
  deadlineBefore: string;
  deadlineAfter: string;
  confirmedAt: string;
  reason: string | null;
};

/** Phí nâng gói / gia hạn của một vé (effectiveAmountVnd đã tính các lần sửa). */
export type TimeCharge = {
  id: string;
  timeChangeId: string;
  ticketId: string;
  chargeKind: 'upgrade' | 'extension';
  amountVnd: string;
  effectiveAmountVnd: string;
};

/** NV08: xem trước phí nâng gói / gia hạn. */
export type TimeQuote = {
  kind: 'upgrade' | 'extension';
  charges: { ticketId: string; amountVnd: string }[];
  totalVnd: string;
};

/** NV13: một điện thoại / trình duyệt khách đã vào bàn. */
export type DeviceSession = {
  id: string;
  guestName: string | null;
  phoneNumber: string | null;
  joinedAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  infoEditedAt: string | null;
  orderCount: number;
};

export type VisitDetail = {
  visit: Visit;
  tickets: Ticket[];
  timeChanges: TimeChange[];
  charges: TimeCharge[];
  /** Số đơn/món chưa xử lý xong (dùng để biết đã được chốt bill chưa). */
  pendingOrders: number;
};

/** Một khoản tiền đã ghi nhận (NV31 payments). */
export type StaffPayment = {
  id: string;
  method: 'cash' | 'bank_transfer';
  receivedAmountVnd: string;
  cashChangeVnd: string;
  appliedAmountVnd: string;
  actualReceivedAt: string;
  correctionNo: number;
};

/** NV31: tạm tính (draft) hoặc bill đã chốt (checkout) / đã thu đủ (paid). */
export type StaffInvoice = {
  status: 'draft' | 'checkout' | 'paid';
  id?: string;
  invoiceCode?: string;
  /** Có khi còn tạm tính (draft). */
  total?: string;
  /** Có sau khi chốt bill (checkout/paid). */
  totalDueVnd?: string;
  remainingVnd?: string;
  paidInFullAt?: string | null;
  checkoutRevision?: number;
  bankTransferAvailable?: boolean;
  bankAccounts?: { id: string; bankName: string; accountNumber: string; accountHolder: string }[];
  guestInfo?: { name?: string; phoneNumber?: string; count?: number };
  items?: { itemKind: string; description: string; amountVnd: string; quantity?: number }[];
  payments?: StaffPayment[];
  attachments?: { id: string; paymentId?: string | null }[];
};

/** NV29: khách bấm "Yêu cầu thanh toán". */
export type PaymentRequest = {
  id: string;
  visitId: string;
  requestedAt: string;
  status: 'open' | 'handled';
  handledAt: string | null;
  guestName: string | null;
  phoneNumber: string | null;
};

/** NV34: nội dung phiếu giấy (tạm tính kèm QR, hoặc bill đã thanh toán). */
export type PaperPreview = {
  document: StaffInvoice & { label: string };
  qr: { amountVnd: string; reference: string; imageUrl: string | null; bankAccount: unknown } | null;
  amounts: { totalVnd: string; remainingVnd: string };
};

// ---------- Hàng đợi in (NV41–NV44) ----------

export type PrintJobStatus = 'pending' | 'queued' | 'claimed' | 'sending' | 'printed' | 'failed' | 'unknown';

export type PrintJob = {
  id: string;
  orderId: string | null;
  invoiceId: string | null;
  invoiceRevision: number | null;
  documentType: string;
  status: PrintJobStatus;
  createdAt: string;
  finishedAt: string | null;
  safeToRetry: boolean;
  isReprint: boolean;
};

export type PrintJobDetail = {
  job: PrintJob & { documentSnapshot?: Record<string, unknown>; reprintReason?: string | null };
  attempts: { id: string; attemptNo?: number; status: string; startedAt?: string; endedAt?: string | null }[];
  resolutions: { id: string; result?: string; reason?: string; recordedAt?: string }[];
};

// ---------- Đơn gọi món (NV17–NV25) ----------

export type StaffOrderStatus = 'pending' | 'approved' | 'completed' | 'rejected' | 'cancelled';

export type StaffOrderItem = {
  id: string;
  dishId: string;
  lineNo: number;
  dishNameSnapshot: string;
  portionSpecSnapshot: string;
  requestedQuantity: number;
  /** Số phần duyệt; phần loại lúc duyệt = requested − approved. */
  approvedQuantity: number;
  /** Tổng đã giao (đã tính các lần sửa). */
  served: number;
  /** Phần loại sau khi duyệt (hết món giữa chừng, khách hủy phần chưa làm). */
  excludedAfter: number;
  note: string;
};

export type StaffOrder = {
  id: string;
  visitId: string;
  creatorSessionId: string | null;
  status: StaffOrderStatus;
  note: string;
  receivedAt: string;
  decidedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  recordOrigin?: string;
  guestName: string | null;
  phoneNumber?: string | null;
  items: StaffOrderItem[];
};

export type Delivery = {
  id: string;
  orderItemId: string;
  servedAt: string;
  quantity: number;
  /** Số phần sau lần sửa gần nhất. */
  effectiveQuantity: number;
};

export type Exclusion = {
  id: string;
  orderItemId: string;
  approvalPhase: 'before_approval' | 'after_approval';
  quantity: number;
  reason: string;
  recordedAt: string;
};

/** NV18: chi tiết đơn. */
export type StaffOrderDetail = {
  order: Omit<StaffOrder, 'items'>;
  items: StaffOrderItem[];
  deliveries: Delivery[];
  exclusions: Exclusion[];
};

/** Số phần còn phải giao của một dòng. */
export const remainingOf = (item: StaffOrderItem) =>
  Math.max(0, item.approvedQuantity - item.served - item.excludedAfter);

// ---------- Còn / hết món (NV22–NV23) ----------

export type AvailabilityDish = {
  id: string;
  name: string;
  groupName: string | null;
  portionSpec: string;
  available: boolean;
  /** false = quản lý đã ngừng món (khác với tạm hết). */
  active: boolean;
  sortOrder?: number;
  imageUrl?: string | null;
};

// ---------- Chat (NV47–NV48) ----------

export type ChatMessage = {
  id: string;
  senderRole: 'guest' | 'staff';
  senderName?: string | null;
  text: string;
  sentAt: string;
};
