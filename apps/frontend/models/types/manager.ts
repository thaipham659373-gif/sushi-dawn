// ============================================================================
// models/types/manager.ts — MÔ TẢ DẠNG DỮ LIỆU PHẦN QUẢN LÝ
// ----------------------------------------------------------------------------
// "type" chỉ mô tả dữ liệu backend trả về trông thế nào. Nó KHÔNG chạy, không hiện lên màn hình;
// nó giúp VS Code gợi ý tên trường và gạch đỏ khi gõ sai.
// Cách dùng: api<InvoiceDetail>('GET', `/manager/invoices/${id}`) → kết quả có dạng kiểu đó.
// Mỗi kiểu bên dưới ghi: là gì · API nào trả về (mã trong apps/backend/src/config/ui-catalog.json) · màn nào dùng.
// ============================================================================

// Kiểu dữ liệu của app quản lý (/quan-ly), theo API ui-v1 (XT02/XT04/XT06, QL...).

// TÀI KHOẢN QUẢN LÝ ĐANG ĐĂNG NHẬP · nằm trong ManagerSessionInfo · Dùng ở: ManagerProvider.tsx
export type ManagerAccount = {
  id: string;
  displayName: string;
  role: 'manager';
};

// PHIÊN ĐĂNG NHẬP QUẢN LÝ (tài khoản, mã CSRF, hạn phiên) · API: XT04 GET /auth/manager/session · Dùng ở: ManagerProvider.tsx
/** XT02 / XT04: phiên quản lý (cookie HttpOnly `sd_manager`) + csrfToken cho lệnh ghi. */
export type ManagerSessionInfo = {
  account: ManagerAccount;
  session: { expiresAt: string };
  csrfToken: string;
};

// TÀI KHOẢN NGÂN HÀNG NHẬN TIỀN · nằm trong BankConfig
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

// CẤU HÌNH NHẬN CHUYỂN KHOẢN + ETag · API: QL25 GET (xem) / QL26 PUT (lưu) /manager/bank-account · Dùng ở: nhan-chuyen-khoan/BankScreen, OverviewScreen
/** QL25 trả cả ETag: sửa lần sau phải gửi lại trong If-Match (lần đầu gửi If-None-Match: *). */
export type BankConfig = { bankAccount: BankAccount | null; etag: string | null };

// MỘT TRANG CỦA DANH SÁCH: các dòng + mã trang sau (null = hết trang). Xem models/fetch-all.ts
export type Page<T> = { items: T[]; nextCursor: string | null };

// MỘT TÀI KHOẢN NHÂN VIÊN · API: QL27 GET /manager/employees · Dùng ở: nhan-vien/EmployeesScreen, ManagePanel, InvoiceDetailScreen (tra tên người thao tác)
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

// MỘT BÀN ĂN · API: QL32 GET /manager/tables · Dùng ở: ban/TablesScreen, TimesScreen, InvoiceDetailScreen
/** QL32: bàn ăn (gồm cả bàn ngừng dùng), sắp theo mã. */
export type DiningTable = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  hasOpenVisit: boolean;
};

// LINK QR CỦA MỘT BÀN · API: QL31 GET /manager/tables/{tableId}/qr · Dùng ở: ban/TablesScreen.tsx
/** QL31: link cố định in trên QR dán ở bàn. */
export type TableQr = { tableCode: string; url: string };

// MỘT NHÓM MÓN · API: QL11 GET /manager/menu/groups · Dùng ở: thuc-don/nhom/GroupsScreen, MenuScreen, DishEditor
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

// MỘT MÓN (phía quản lý) · API: QL14 GET /manager/menu/dishes · Dùng ở: thuc-don/MenuScreen, DishEditor, GroupsScreen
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

// MỘT MÓN + ETag để sửa · API: QL16 GET /manager/menu/dishes/{dishId} · Dùng ở: DishEditor, MenuScreen
/** QL16: món + ETag cho QL17/QL18/QL19. */
export type DishDetail = { dish: Dish; etag: string };

// TRẠNG THÁI BẢN CHÍNH SÁCH: nháp · đã công bố · đã thay thế · nằm trong Policy
export type PolicyStatus = 'draft' | 'published' | 'retired';

// MỘT BẢN CHÍNH SÁCH GIÁ (trong danh sách) · API: QL20 GET /manager/policies · Dùng ở: chinh-sach/PoliciesScreen, PolicyEditor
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

// MỘT MỨC GIÁ VÉ trong bản chính sách · nằm trong PolicyDetail
export type PolicyRate = {
  id: string;
  rateKind: 'package' | 'extension';
  durationMinutes: number;
  ageCategory: 'adult' | 'child';
  amountVnd: string;
};

// MỘT ĐỢT ƯU ĐÃI NGÀY LỄ · nằm trong PolicyDetail
/** Đợt ưu đãi ngày lễ: từ `minimumParticipants` người miễn `freeTicketCount` vé thấp nhất (cố định 4 / 1). */
export type PolicyPromotion = {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  minimumParticipants: number;
  freeTicketCount: number;
};

// CHI TIẾT BẢN CHÍNH SÁCH (giá, ưu đãi) + ETag · API: QL21 GET /manager/policies/{policyId} · Dùng ở: PolicyEditor, PoliciesScreen
/** QL21: chính sách đầy đủ + ETag cho QL23 / QL24. */
export type PolicyDetail = {
  policy: Policy & { rates: PolicyRate[]; promotions: PolicyPromotion[] };
  etag: string;
};

// MỘT BILL TRONG DANH SÁCH BILL & GIAO DỊCH · API: QL07 GET /manager/invoices · Dùng ở: bill/InvoicesScreen.tsx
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

// MỘT KHOẢN THU TRONG BILL · nằm trong InvoiceDetail
export type InvoicePayment = {
  id: string;
  method: 'cash' | 'bank_transfer';
  receivedAmountVnd: string;
  cashChangeVnd: string;
  appliedAmountVnd: string;
  actualReceivedAt: string;
};

// MỘT LẦN SỬA KHOẢN THU (trước → sau, lý do) · nằm trong InvoiceDetail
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

// MỘT KHOẢN HOÀN TIỀN · nằm trong InvoiceDetail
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

// MỘT ẢNH CHỨNG TỪ · nằm trong InvoiceDetail (ảnh xem qua QL10 GET /manager/attachments/{id}/content)
/** Ảnh chứng từ: nội dung đọc qua QL10, không có đường dẫn lưu trữ riêng. */
export type InvoiceAttachment = {
  id: string;
  paymentId: string | null;
  refundId: string | null;
  mediaType: string;
  byteSize: string;
  uploadedAt: string;
};

// CHI TIẾT MỘT BILL (khoản tính, khoản thu, sửa, hoàn, chứng từ) · API: QL08 GET /manager/invoices/{invoiceId} · Dùng ở: bill/InvoiceDetailScreen.tsx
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

// LỊCH SỬ LƯỢT ĂN CỦA BILL (vé, đổi giờ, các đơn) · API: QL09 GET /manager/visits/{visitId} · Dùng ở: InvoiceDetailScreen.tsx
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

// SỐ TỔNG QUAN (doanh thu, tiền vào/ra, khách, lượt) · API: QL01 GET /manager/reports/overview · Dùng ở: OverviewScreen.tsx
/** QL01: số liệu tổng quan trong kỳ (ngày kinh doanh 09:00 → 09:00). */
export type ReportOverview = {
  revenueVnd: string;
  cashInVnd: string;
  cashOutVnd: string;
  visits: number;
  guests: number;
};

// DOANH THU MỘT NGÀY / THÁNG · API: QL02 GET /manager/reports/revenue · Dùng ở: doanh-thu/RevenueScreen, OverviewScreen, CashFlowScreen
/** QL02: doanh thu theo kỳ (`period` = YYYY-MM-DD | YYYY-MM | YYYY). */
export type RevenueRow = { period: string; revenueVnd: string; cashInVnd: string; cashOutVnd: string };

// MỘT GIAO DỊCH TIỀN VÀO / RA · API: QL03 GET /manager/reports/cash-flow · Dùng ở: tien-vao-ra/CashFlowScreen, RevenueScreen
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

// SỐ KHÁCH MỘT NGÀY · API: QL04 GET /manager/reports/guests · Dùng ở: khach-hang/GuestsScreen.tsx
/** QL04: khách theo kỳ (`day` = YYYY-MM-DD | YYYY-MM | YYYY). */
export type GuestRow = {
  day: string;
  visits: number;
  participants: number;
  adults: number;
  children: number;
};

// THỜI GIAN DÙNG BÀN CỦA MỘT LƯỢT · API: QL05 GET /manager/reports/table-times · Dùng ở: thoi-gian/TimesScreen.tsx
/** QL05: một lượt: mở → đóng thực tế (`tableSeconds` null nếu chưa đóng). */
export type TableTimeRow = {
  id: string;
  diningTableId: string;
  openedAt: string;
  closedAt: string | null;
  tableSeconds: number | null;
  participants: number;
};

// THỜI GIAN CHỜ MÓN · API: QL06 GET /manager/reports/dish-wait-times · Dùng ở: thoi-gian/TimesScreen.tsx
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
