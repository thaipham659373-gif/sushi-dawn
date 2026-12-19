// ============================================================================
// models/types/staff.ts — MÔ TẢ DẠNG DỮ LIỆU PHẦN NHÂN VIÊN
// ----------------------------------------------------------------------------
// "type" chỉ mô tả dữ liệu backend trả về trông thế nào. Nó KHÔNG chạy, không hiện lên màn hình;
// nó giúp VS Code gợi ý tên trường và gạch đỏ khi gõ sai.
// Cách dùng: api<StaffInvoice>('GET', `/staff/visits/${id}/invoice`) → kết quả có dạng kiểu đó.
// Mỗi kiểu bên dưới ghi: là gì · API nào trả về (mã trong apps/backend/src/config/ui-catalog.json) · màn nào dùng.
// ============================================================================

// Kiểu dữ liệu web nhân viên, đặt theo phản hồi thật của backend (đã camelCase).
// Tiền là chuỗi số nguyên VND ("300000"); giờ là chuỗi ISO.

// TÀI KHOẢN NHÂN VIÊN ĐANG ĐĂNG NHẬP (tên, vai trò) · nằm trong StaffSessionInfo · Dùng ở: StaffProvider.tsx
export type StaffAccount = {
  id: string;
  username?: string;
  displayName: string;
  role: 'staff';
};

// PHIÊN ĐĂNG NHẬP NHÂN VIÊN (tài khoản, mã CSRF, hạn phiên) · API: XT03 GET /auth/staff/session · Dùng ở: StaffProvider.tsx
/** XT01 (đăng nhập) và XT03 (kiểm tra phiên). */
export type StaffSessionInfo = {
  account: StaffAccount;
  session: { expiresAt: string };
  csrfToken: string;
};

// 5 TRẠNG THÁI BÀN: trống · đang phục vụ · hết giờ · đã chốt bill · đã thu đủ · nằm trong StaffTable
/** empty: trống · serving: đang phục vụ · expired: hết giờ gọi món · checkout: đã chốt bill · paid: đã thu đủ. */
export type TableState = 'empty' | 'serving' | 'expired' | 'checkout' | 'paid';

// MỘT BÀN TRÊN MÀN BÀN ĂN (trạng thái, lượt, số đơn chờ, số phần chưa giao...) · API: NV01 GET /staff/tables (SSE HT02 cũng gửi danh sách này) · Dùng ở: StaffProvider, TablesScreen, TableHead, BillScreen...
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

// MỘT TRANG CỦA DANH SÁCH: các dòng + mã trang sau (null = hết trang). Xem models/fetch-all.ts
export type Page<T> = { items: T[]; nextCursor: string | null };

// KHÁCH GỌI NHÂN VIÊN · API: NV26 GET /staff/assistance-requests · Dùng ở: AssistancePanel.tsx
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

// MỘT MỨC GIÁ VÉ (gói 60/90 phút, người lớn / trẻ em) · nằm trong PublicRestaurant · Dùng ở: OpenVisitScreen.tsx
export type PolicyRate = {
  id?: string;
  rateKind: 'package' | 'extension' | 'upgrade';
  ageCategory: 'adult' | 'child';
  durationMinutes: number;
  amountVnd: string;
};

// THÔNG TIN NHÀ HÀNG + BẢNG GIÁ ĐANG ÁP DỤNG · API: CC01 GET /public/restaurant · Dùng ở: mo-luot/OpenVisitScreen.tsx
/** CC01: giá gói đang áp dụng (dùng để tạm tính khi mở lượt). */
export type PublicRestaurant = {
  restaurant: { name: string; openingHours: string };
  packages: PolicyRate[];
  promotionTerms: unknown[];
};

// MỘT VÉ CỦA LƯỢT (người lớn / trẻ em, còn ngồi hay đã rời) · nằm trong VisitDetail · Dùng ở: TableScreen, GuestTimeScreen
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

// THÔNG TIN LƯỢT ĂN (gói, giờ mở, hạn gọi món...) · nằm trong VisitDetail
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

// MỘT LẦN NÂNG GÓI / GIA HẠN GIỜ · nằm trong VisitDetail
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

// MỘT KHOẢN PHÍ KHI NÂNG GÓI / GIA HẠN · nằm trong TimeQuote
/** Phí nâng gói / gia hạn của một vé (effectiveAmountVnd đã tính các lần sửa). */
export type TimeCharge = {
  id: string;
  timeChangeId: string;
  ticketId: string;
  chargeKind: 'upgrade' | 'extension';
  amountVnd: string;
  effectiveAmountVnd: string;
};

// XEM TRƯỚC PHÍ NÂNG GÓI / GIA HẠN trước khi xác nhận · API: NV08 POST /staff/visits/{visitId}/time-changes/quote · Dùng ở: GuestTimeScreen.tsx
/** NV08: xem trước phí nâng gói / gia hạn. */
export type TimeQuote = {
  kind: 'upgrade' | 'extension';
  charges: { ticketId: string; amountVnd: string }[];
  totalVnd: string;
};

// MỘT MÁY KHÁCH ĐANG VÀO BÀN (tên, SĐT, giờ vào) · API: NV13 GET /staff/visits/{visitId}/devices · Dùng ở: thiet-bi/DevicesScreen.tsx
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

// CHI TIẾT LƯỢT ĂN (lượt + các vé + lịch sử đổi giờ) · API: NV04 GET /staff/visits/{visitId} · Dùng ở: TableScreen, GuestTimeScreen, PaperScreen
export type VisitDetail = {
  visit: Visit;
  tickets: Ticket[];
  timeChanges: TimeChange[];
  charges: TimeCharge[];
  /** Số đơn/món chưa xử lý xong (dùng để biết đã được chốt bill chưa). */
  pendingOrders: number;
};

// MỘT KHOẢN THU (tiền mặt / chuyển khoản) · nằm trong StaffInvoice · Dùng ở: bill/BillScreen.tsx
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

// BILL CỦA LƯỢT (tạm tính hoặc đã chốt, các khoản đã thu, còn thiếu) · API: NV31 GET /staff/visits/{visitId}/invoice · Dùng ở: BillScreen, TableScreen, PaperScreen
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

// YÊU CẦU THANH TOÁN CỦA KHÁCH · API: NV29 GET /staff/payment-requests · Dùng ở: thanh-toan/PaymentsScreen, BillScreen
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

// NỘI DUNG XEM TRƯỚC PHIẾU IN (tạm tính / bill) · API: NV34 GET /staff/invoices/{invoiceId}/paper-preview · Dùng ở: PaperPreviewBox.tsx
/** NV34: nội dung phiếu giấy (tạm tính kèm QR, hoặc bill đã thanh toán). */
export type PaperPreview = {
  document: StaffInvoice & { label: string };
  qr: { amountVnd: string; reference: string; imageUrl: string | null; bankAccount: unknown } | null;
  amounts: { totalVnd: string; remainingVnd: string };
};

// ---------- Hàng đợi in (NV41–NV44) ----------

// TRẠNG THÁI MỘT VIỆC IN (chờ in, đã in, lỗi...) · nằm trong PrintJob
export type PrintJobStatus = 'pending' | 'queued' | 'claimed' | 'sending' | 'printed' | 'failed' | 'unknown';

// MỘT VIỆC IN TRONG HÀNG ĐỢI · API: NV41 GET /staff/print-jobs · Dùng ở: hang-doi-in/PrintQueueScreen.tsx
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

// CHI TIẾT MỘT VIỆC IN · API: NV42 GET /staff/print-jobs/{printJobId} · Dùng ở: PrintQueueScreen.tsx
export type PrintJobDetail = {
  job: PrintJob & { documentSnapshot?: Record<string, unknown>; reprintReason?: string | null };
  attempts: { id: string; attemptNo?: number; status: string; startedAt?: string; endedAt?: string | null }[];
  resolutions: { id: string; result?: string; reason?: string; recordedAt?: string }[];
};

// ---------- Đơn gọi món (NV17–NV25) ----------

// TRẠNG THÁI ĐƠN (chờ duyệt, đang phục vụ, hoàn tất, từ chối, hủy) · nằm trong StaffOrder
export type StaffOrderStatus = 'pending' | 'approved' | 'completed' | 'rejected' | 'cancelled';

// MỘT MÓN TRONG ĐƠN (số gọi, số nhận, đã giao, đã loại) · nằm trong StaffOrder / StaffOrderDetail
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

// MỘT ĐƠN TRONG DANH SÁCH ĐƠN · API: NV17 GET /staff/orders · Dùng ở: don/OrdersScreen, giao-mon/DeliveryScreen, TableOrders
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

// MỘT LẦN GHI GIAO MÓN · nằm trong StaffOrderDetail · Dùng ở: ServePanel.tsx
export type Delivery = {
  id: string;
  orderItemId: string;
  servedAt: string;
  quantity: number;
  /** Số phần sau lần sửa gần nhất. */
  effectiveQuantity: number;
};

// MỘT LẦN LOẠI PHẦN (bếp hết món...) · nằm trong StaffOrderDetail
export type Exclusion = {
  id: string;
  orderItemId: string;
  approvalPhase: 'before_approval' | 'after_approval';
  quantity: number;
  reason: string;
  recordedAt: string;
};

// CHI TIẾT MỘT ĐƠN (món, lịch sử giao, lịch sử loại) · API: NV18 GET /staff/orders/{orderId} · Dùng ở: OrderScreen, ApproveForm, ServePanel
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

// MỘT MÓN Ở MÀN CÒN / HẾT MÓN · API: NV22 GET /staff/menu/availability · Dùng ở: con-het/AvailabilityScreen.tsx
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

// MỘT TIN NHẮN CHAT · API: NV47 GET /staff/visits/{visitId}/chat (khách: KH14) · Dùng ở: ChatBox.tsx (nhân viên), chat/ChatScreen.tsx (khách)
export type ChatMessage = {
  id: string;
  senderRole: 'guest' | 'staff';
  senderName?: string | null;
  text: string;
  sentAt: string;
};
export type Chat = { closed: boolean; messages: (ChatMessage & { phoneNumber?: string | null })[] };
export type Validation = { canCommit: boolean; issues: string[] };
export type PayResult = {
  paidInFull?: boolean;
  remainingVnd?: string;
  visitClosed?: boolean;
  visitCloseError?: string;
};
