// =============================================================================
// CẤU HÌNH · Danh mục endpoint của API cũ (Bearer token)
// -----------------------------------------------------------------------------
// Mỗi dòng add(...) khai báo: phương thức, đường dẫn, quyền, nhóm nghiệp vụ, tên thao tác, schema,
// mô tả. routes/legacy.routes.ts đọc danh mục để đăng ký đường dẫn; controllers/legacy.controller.ts
// tìm hàm Model theo (nhóm, thao tác) trong models/shared/run.ts; utils/openapi.ts sinh tài liệu.
// Đây là dữ liệu, giống config/ui-catalog.json của API giao diện.
// =============================================================================
import type { SchemaName } from '../validators/schemas.js';
export interface Endpoint {
  method: 'get' | 'post' | 'put' | 'patch';
  path: string;
  permission: 'public' | 'account' | 'internal' | 'staff' | 'manager' | 'device' | 'agent';
  service: 'management' | 'operations' | 'finance' | 'printing' | 'reports' | 'system';
  action: string;
  schema: SchemaName;
  summary: string;
  detail: string;
}
export const endpoints: Endpoint[] = [];
function add(
  method: Endpoint['method'],
  path: string,
  permission: Endpoint['permission'],
  service: Endpoint['service'],
  action: string,
  schema: SchemaName,
  summary: string,
  detail: string,
) {
  endpoints.push({ method, path, permission, service, action, schema, summary, detail });
}
add(
  'get',
  '/health/live',
  'public',
  'system',
  'live',
  'empty',
  'Kiểm tra tiến trình',
  'Trả trạng thái sống của API, không kiểm tra database và không lộ cấu hình.',
);
add(
  'get',
  '/health/ready',
  'internal',
  'system',
  'ready',
  'empty',
  'Kiểm tra ba database',
  'Gửi SELECT 1 riêng đến management, operations và finance; lỗi trả 503.',
);
add(
  'post',
  '/auth/login',
  'public',
  'management',
  'login',
  'login',
  'Đăng nhập',
  'Đối chiếu mật khẩu scrypt; nhân viên phải ở mạng được cấu hình. Token trả một lần, hash nằm trong account_sessions.',
);
add(
  'get',
  '/auth/me',
  'account',
  'management',
  'me',
  'empty',
  'Tài khoản hiện tại',
  'Lấy danh tính từ Bearer token đã xác minh, không tin x-staff-id.',
);
add(
  'post',
  '/auth/logout',
  'account',
  'management',
  'logout',
  'empty',
  'Đăng xuất',
  'Thu hồi phiên hiện tại; token không dùng được cho lần gọi tiếp theo.',
);
add(
  'get',
  '/manager/accounts',
  'manager',
  'management',
  'accounts',
  'empty',
  'Danh sách tài khoản',
  'Không trả password_hash hoặc token_hash; hỗ trợ limit/offset.',
);
add(
  'post',
  '/manager/accounts',
  'manager',
  'management',
  'createAccount',
  'account',
  'Tạo tài khoản',
  'Tên đăng nhập chuẩn hóa, mật khẩu tối thiểu 12 ký tự, vai trò staff hoặc manager.',
);
add(
  'patch',
  '/manager/accounts/:accountId/status',
  'manager',
  'management',
  'accountStatus',
  'accountStatus',
  'Khóa/mở tài khoản',
  'Thu hồi phiên cũ; ngăn tự khóa và ngăn khóa quản lý hoạt động cuối cùng.',
);
add(
  'put',
  '/manager/accounts/:accountId/password',
  'manager',
  'management',
  'password',
  'password',
  'Đặt lại mật khẩu',
  'Hash bằng scrypt và thu hồi toàn bộ phiên cũ của tài khoản đích.',
);
add(
  'get',
  '/manager/menu/groups',
  'manager',
  'management',
  'groups',
  'empty',
  'Danh sách nhóm món',
  'Bao gồm nhóm đã ngừng để quản lý, hỗ trợ phân trang.',
);
add(
  'post',
  '/manager/menu/groups',
  'manager',
  'management',
  'createGroup',
  'group',
  'Tạo nhóm món',
  'Lưu tên, thứ tự và trạng thái hoạt động; SQL ngăn trùng tên nhóm đang hoạt động.',
);
add(
  'put',
  '/manager/menu/groups/:groupId',
  'manager',
  'management',
  'updateGroup',
  'group',
  'Cập nhật nhóm món',
  'Dùng active=false để ngừng nhóm, không xóa lịch sử đơn. PUT gửi toàn bộ trường trong schema.',
);
add(
  'get',
  '/manager/menu/dishes',
  'manager',
  'management',
  'dishes',
  'empty',
  'Danh sách món quản trị',
  'Bao gồm món đã ngừng và phiên bản nội dung.',
);
add(
  'post',
  '/manager/menu/dishes',
  'manager',
  'management',
  'createDish',
  'dish',
  'Thêm món',
  'Ảnh tùy chọn; portionSpec bắt buộc, đơn vị luôn là phần; xác minh nhóm tồn tại.',
);
add(
  'put',
  '/manager/menu/dishes/:dishId',
  'manager',
  'management',
  'updateDish',
  'dish',
  'Sửa/ngừng món',
  'Tăng content_version; đơn cũ giữ snapshot. imageStorageKey=null để gỡ ảnh metadata; chưa tải ảnh món qua endpoint này.',
);
add(
  'patch',
  '/staff/menu/dishes/:dishId/availability',
  'staff',
  'management',
  'availability',
  'availability',
  'Bật/tắt còn món',
  'available=false vẫn hiện món trên menu nhưng cấm gọi; quyền riêng nhân viên.',
);
add(
  'get',
  '/manager/policies',
  'manager',
  'management',
  'policies',
  'empty',
  'Danh sách chính sách',
  'Lấy các phiên bản giá; bản đã công bố không sửa trực tiếp qua API.',
);
add(
  'post',
  '/manager/policies',
  'manager',
  'management',
  'createPolicy',
  'policy',
  'Tạo chính sách giá',
  'Cần đủ 8 mức giá không trùng; giá trẻ em đúng tỷ lệ. Ưu đãi luôn đủ 4 người miễn một vé; lịch có startsAt/endsAt.',
);
add(
  'post',
  '/manager/policies/:policyId/publish',
  'manager',
  'management',
  'publishPolicy',
  'empty',
  'Công bố chính sách',
  'Chỉ bản draft được công bố; lượt mở sau effectiveAt nhận snapshot mới.',
);
add(
  'get',
  '/staff/tables',
  'staff',
  'operations',
  'tables',
  'empty',
  'Danh sách bàn vận hành',
  'Trả thông tin bàn và lượt đang mở, không cấp quyền cho thiết bị.',
);
add(
  'post',
  '/manager/tables',
  'manager',
  'operations',
  'createTable',
  'table',
  'Tạo bàn',
  'Get the fixed signed QR URL via QL31. Table keys are HMAC-signed with TABLE_QR_SECRET.',
);
add(
  'patch',
  '/manager/tables/:tableId/status',
  'manager',
  'operations',
  'tableStatus',
  'tableStatus',
  'Ngừng/mở danh mục bàn',
  'Không đổi trạng thái khi bàn còn lượt mở; không phải thao tác mở/đóng lượt phục vụ.',
);
add(
  'post',
  '/staff/tables/:tableId/visits',
  'staff',
  'operations',
  'openVisit',
  'open',
  'Mở lượt và tạo vé',
  'Khóa bàn, chọn chính sách đã công bố, chụp giá/ưu đãi, tạo một tickets cho mỗi người trong cùng transaction operations.',
);
add(
  'get',
  '/staff/visits',
  'staff',
  'operations',
  'visits',
  'empty',
  'Danh sách lượt',
  'Phân trang theo thời điểm mở giảm dần.',
);
add(
  'get',
  '/staff/visits/:visitId',
  'staff',
  'operations',
  'visit',
  'empty',
  'Chi tiết lượt',
  'Hạn gọi và trạng thái mở/đóng độc lập với trạng thái bill.',
);
add(
  'get',
  '/staff/visits/:visitId/tickets',
  'staff',
  'operations',
  'tickets',
  'empty',
  'Vé trong lượt',
  'Theo dõi số vé, nhóm tuổi, tiền gốc, giờ đến/rời.',
);
add(
  'post',
  '/staff/visits/:visitId/guests',
  'staff',
  'operations',
  'addGuests',
  'guests',
  'Thêm khách',
  'Tạo vé theo gói hiện tại và snapshot giá, giữ hạn chung; không thêm sau chốt bill.',
);
add(
  'post',
  '/staff/visits/:visitId/departures',
  'staff',
  'operations',
  'depart',
  'depart',
  'Ghi khách rời',
  'Giữ vé và tiền vé; chỉ đánh dấu departed_at, không giảm phí do rời sớm.',
);
add(
  'patch',
  '/staff/visits/:visitId/tickets/:ticketId',
  'staff',
  'operations',
  'correctTicket',
  'correction',
  'Sửa nhóm tuổi nhập nhầm',
  'Trước chốt bill; audit tuổi trước/sau và tính lại phí nâng/gia hạn bằng correction, giữ khoản phí gốc.',
);
add(
  'post',
  '/staff/visits/:visitId/extensions',
  'staff',
  'operations',
  'extend',
  'time',
  'Gia hạn 30/60 phút',
  'Tính phí người còn dùng; chưa hết cộng hạn cũ, đã hết tính từ hiện tại; không cho sau chốt bill.',
);
add(
  'post',
  '/staff/visits/:visitId/upgrade',
  'staff',
  'operations',
  'upgrade',
  'empty',
  'Nâng 60 lên 90 phút',
  'Trước hết giờ và trước gia hạn; cộng đúng 30 phút theo xác nhận người dùng, giữ giờ mở và thu chênh theo vé còn dùng.',
);
add(
  'get',
  '/staff/visits/:visitId/devices',
  'staff',
  'operations',
  'devices',
  'empty',
  'Danh sách máy được cấp',
  'Không trả token/hash; xem trạng thái để thu hồi từng máy.',
);
add(
  'post',
  '/staff/devices/:deviceId/revoke',
  'staff',
  'operations',
  'revokeDevice',
  'reason',
  'Thu hồi máy',
  'Khóa lượt trước khi thu hồi để tuần tự với gửi món; bắt buộc lý do.',
);
add(
  'get',
  '/guest/visits/:visitId',
  'device',
  'operations',
  'visit',
  'empty',
  'Khách xem lượt',
  'Thiết bị chỉ xem lượt được cấp; hết thời hạn vẫn xem được đến khi đóng/thu hồi.',
);
add(
  'get',
  '/guest/menu',
  'device',
  'management',
  'menu',
  'empty',
  'Thực đơn khách',
  'Chỉ món và nhóm hoạt động; món hết vẫn hiện available=false; trả content_version để gửi món.',
);
add(
  'get',
  '/guest/visits/:visitId/orders',
  'device',
  'operations',
  'orders',
  'empty',
  'Lịch sử đơn chung của bàn',
  'Máy hợp lệ cùng lượt xem chung; trả số yêu cầu, duyệt, loại sau duyệt và lượng giao hiệu lực.',
);
add(
  'get',
  '/staff/visits/:visitId/orders',
  'staff',
  'operations',
  'orders',
  'empty',
  'Đơn của lượt cho nhân viên',
  'Lấy trạng thái và tiến độ từng dòng để duyệt/giao; phân trang đơn.',
);
add(
  'post',
  '/guest/visits/:visitId/orders',
  'device',
  'operations',
  'createOrder',
  'order',
  'Gửi đơn',
  'Khóa lượt, kiểm tra hạn và bill, món/nhóm còn hoạt động, available và phiên bản nội dung. Tạo snapshot và chống gửi lặp trong cùng operations transaction.',
);
add(
  'post',
  '/guest/orders/:orderId/cancel',
  'device',
  'operations',
  'cancelOrder',
  'reason',
  'Hủy đơn chưa duyệt',
  'Chỉ máy tạo được hủy pending; muốn đổi món thì gửi đơn mới nếu còn quyền gọi.',
);
add(
  'post',
  '/staff/orders/:orderId/approve',
  'staff',
  'operations',
  'approve',
  'approve',
  'Duyệt hoặc từ chối đơn',
  'Quyết định đủ từng dòng một lần; phần loại bắt buộc lý do; có món duyệt thì tạo phiếu bếp cùng transaction.',
);
add(
  'post',
  '/staff/order-items/:itemId/deliveries',
  'staff',
  'operations',
  'serve',
  'quantity',
  'Ghi một lần giao',
  'Không vượt phần được duyệt trừ phần loại sau duyệt; đủ thì hoàn tất đơn.',
);
add(
  'post',
  '/staff/order-items/:itemId/exclusions',
  'staff',
  'operations',
  'exclude',
  'exclude',
  'Loại phần chưa giao',
  'Giữ lịch sử/lý do; nhân viên phải trao đổi trực tiếp với bếp. Không tự in phiếu điều chỉnh.',
);
add(
  'post',
  '/staff/deliveries/:deliveryId/corrections',
  'staff',
  'operations',
  'correctServing',
  'servingCorrection',
  'Sửa số phần giao nhầm',
  'Lưu trước/sau, lý do, người và giờ; tính từ correction mới nhất; không sửa sau chốt bill.',
);
add(
  'post',
  '/guest/visits/:visitId/payment-requests',
  'device',
  'operations',
  'requestPayment',
  'empty',
  'Yêu cầu thanh toán',
  'Chỉ tạo thông báo, không tự khóa gọi hoặc chốt bill.',
);
add(
  'get',
  '/staff/visits/:visitId/payment-requests',
  'staff',
  'operations',
  'paymentRequests',
  'empty',
  'Xem yêu cầu thanh toán',
  'Lấy các yêu cầu theo lượt, mới nhất trước.',
);
add(
  'get',
  '/staff/visits/:visitId/history',
  'staff',
  'operations',
  'history',
  'empty',
  'Xem lịch sử lượt',
  'Trả các correction số khách và lần nâng/gia hạn, có phân trang.',
);
add(
  'get',
  '/guest/visits/:visitId/bill',
  'device',
  'finance',
  'bill',
  'empty',
  'Khách xem bill',
  'Không trả ngân hàng, QR hoặc ảnh chứng từ; draft là dự tính tính từ vé/phí.',
);
add(
  'get',
  '/staff/visits/:visitId/bill',
  'staff',
  'finance',
  'bill',
  'empty',
  'Nhân viên xem bill',
  'Xem tổng, dòng giá, khoản thu và số còn cần thu; chưa chốt trả dự tính.',
);
add(
  'get',
  '/manager/bank-accounts',
  'manager',
  'finance',
  'banks',
  'empty',
  'Tài khoản nhận tiền',
  'Dữ liệu thật do người dùng cấu hình, không seed số tài khoản giả.',
);
add(
  'post',
  '/manager/bank-accounts',
  'manager',
  'finance',
  'createBank',
  'bank',
  'Thêm tài khoản nhận',
  'Lưu ngân hàng, số tài khoản, chủ tài khoản trong finance.',
);
add(
  'post',
  '/staff/visits/:visitId/checkout',
  'staff',
  'finance',
  'checkout',
  'checkout',
  'Chốt bill',
  'Khóa lượt, hết đơn chờ/giao; tính vé, nâng/gia hạn và miễn một vé rẻ nhất; giữ snapshot tài khoản cho chuyển khoản.',
);
add(
  'post',
  '/staff/invoices/:invoiceId/cancel-checkout',
  'staff',
  'finance',
  'cancelCheckout',
  'reason',
  'Hủy chốt chưa thu',
  'Chỉ khi chưa có khoản thu nào; giữ revision/items lịch sử; được gọi lại chỉ khi còn hạn.',
);
add(
  'post',
  '/staff/invoices/:invoiceId/payments',
  'staff',
  'finance',
  'recordPayment',
  'payment',
  'Xác nhận tiền đã nhận',
  'Tiền mặt thu đủ, tính tiền thừa; chuyển khoản cho thu bù cùng phương thức, bắt buộc verified, mã giao dịch và ảnh. Không tự kiểm tra ngân hàng.',
);
add(
  'post',
  '/staff/payments/:paymentId/refunds',
  'staff',
  'finance',
  'refund',
  'refund',
  'Ghi nhận tiền thực hoàn',
  'Hoàn cùng phương thức, không vượt lượng có thể hoàn; sale_reduction giảm doanh thu, excess_change chỉ dòng tiền; giữ trạng thái bill paid.',
);
add(
  'post',
  '/staff/payments/:paymentId/corrections',
  'staff',
  'finance',
  'correctPayment',
  'paymentCorrection',
  'Sửa số tiền đã ghi nhận nhầm',
  'Không chuyển tiền; giữ payment gốc, ghi trước/sau. Phiên bản này chỉ sửa số thực nhận và tiền thừa, giữ nguyên số áp dụng bill; muốn giảm giá bán phải ghi refund sale_reduction.',
);
add(
  'post',
  '/staff/visits/:visitId/tickets/:ticketId/invalidate',
  'staff',
  'operations',
  'invalidateTicket',
  'reason',
  'Vô hiệu vé nhập dư',
  'Chỉ sửa vé cho người thực tế chưa dùng buffet trước chốt; bắt buộc lý do, không dùng cho khách đã ăn rồi rời sớm. Giữ audit và không cho vô hiệu vé cuối.',
);
add(
  'post',
  '/staff/visits/:visitId/payment-requests/:requestId/handle',
  'staff',
  'operations',
  'handlePaymentRequest',
  'empty',
  'Tiếp nhận yêu cầu thanh toán',
  'Đánh dấu handled cùng người và giờ; không tự chốt bill hoặc thu tiền.',
);
add(
  'post',
  '/staff/invoices/:invoiceId/provisional-print',
  'staff',
  'finance',
  'provisional',
  'print',
  'Đặt in tạm tính',
  'Chỉ bill checkout; snapshot số còn cần thu và dữ liệu ngân hàng nếu chuyển khoản; ghi finance outbox, không tạo payment.',
);
add(
  'post',
  '/staff/invoices/:invoiceId/paid-print',
  'staff',
  'finance',
  'paidBill',
  'print',
  'Đặt in bill đã thanh toán',
  'Chỉ bill paid; ghi outbox với chi tiết tiền, không đưa danh sách món buffet vào bill.',
);
add(
  'post',
  '/staff/visits/:visitId/close',
  'staff',
  'operations',
  'closeVisit',
  'close',
  'Đóng lượt',
  'Yêu cầu guestsLeft=true, không còn đơn chờ/giao, bill paid; thu hồi máy và ghi khách đã rời trong transaction operations.',
);
add(
  'get',
  '/manager/invoices',
  'manager',
  'finance',
  'invoices',
  'empty',
  'Danh sách bill để đối chiếu',
  'Quản lý có quyền đọc, không kế thừa quyền thu/hoàn.',
);
add(
  'get',
  '/internal/invoices/:invoiceId/attachments',
  'internal',
  'finance',
  'attachments',
  'empty',
  'Danh sách chứng từ',
  'Nhân viên/quản lý được xem metadata, không trả khóa storage; khách không có quyền.',
);
add(
  'get',
  '/internal/attachments/:attachmentId/content',
  'internal',
  'system',
  'attachment',
  'empty',
  'Đọc ảnh chứng từ',
  'Xác thực trước khi đọc tệp riêng; Content-Type khớp metadata và Cache-Control no-store.',
);
add(
  'get',
  '/staff/printers',
  'staff',
  'printing',
  'printers',
  'empty',
  'Danh sách máy in',
  'Ban đầu cấu hình máy giả lập; không giả định model hoặc IP máy thật.',
);
add(
  'post',
  '/manager/printers',
  'manager',
  'printing',
  'createPrinter',
  'printer',
  'Tạo máy in giả lập',
  'connection_mode=simulation; chưa triển khai cấu hình giao thức máy LAN thật.',
);
add(
  'post',
  '/manager/print-agents',
  'manager',
  'printing',
  'createAgent',
  'agent',
  'Cấp credential agent',
  'Token agent khác token người dùng, không cấp thông tin kết nối database.',
);
add(
  'post',
  '/manager/print-agents/:agentId/revoke',
  'manager',
  'printing',
  'revokeAgent',
  'empty',
  'Thu hồi agent',
  'active=false và revoked_at; agent không xác thực được ở yêu cầu tiếp theo.',
);
add(
  'get',
  '/staff/print-jobs',
  'staff',
  'printing',
  'jobs',
  'empty',
  'Theo dõi phiếu in',
  'Xem queued/claimed/sending/printed/failed/unknown; không suy trạng thái món/tiền từ kết quả in.',
);
add(
  'post',
  '/staff/print-outbox/dispatch',
  'staff',
  'printing',
  'dispatch',
  'empty',
  'Chuyển outbox sang hàng đợi',
  'Chuyển snapshot finance sang operations với ID cố định; gửi lại không tạo trùng. Có worker nền tự gọi cùng logic.',
);
add(
  'post',
  '/staff/print-jobs/:jobId/reprint',
  'staff',
  'printing',
  'reprint',
  'reprint',
  'Yêu cầu in lại',
  'Chỉ phiếu đã kết thúc, bắt buộc lý do; tạo job mới liên kết gốc, không thay giao dịch.',
);
add(
  'post',
  '/print-agent/jobs/claim',
  'agent',
  'printing',
  'claim',
  'empty',
  'Agent nhận việc',
  'SKIP LOCKED, lease 2 phút, tạo attempt; lease hết thành unknown, không tự in lại.',
);
add(
  'post',
  '/print-agent/jobs/:jobId/sending',
  'agent',
  'printing',
  'sending',
  'empty',
  'Agent báo sắp gửi',
  'Bắt buộc đúng agent sở hữu lease; gọi trước khi gửi byte đến máy in.',
);
add(
  'post',
  '/print-agent/jobs/:jobId/result',
  'agent',
  'printing',
  'printResult',
  'printResult',
  'Agent báo kết quả',
  'printed phải đi qua sending; failed_safe chỉ khi bytesSent=0; unknown cần người kiểm tra.',
);
add(
  'get',
  '/manager/reports/revenue',
  'manager',
  'reports',
  'revenue',
  'empty',
  'Doanh thu và dòng tiền',
  'from/to là ngày kinh doanh, khoảng [from 09:00,to 09:00) giờ Việt Nam; doanh thu từ bill paid trừ sale_reduction.',
);
add(
  'get',
  '/manager/reports/visits',
  'manager',
  'reports',
  'visitReport',
  'empty',
  'Khách và thời gian bàn',
  'Đếm vé hợp lệ, thời gian mở→đóng thực tế; lượt chưa đóng có table_seconds=null.',
);
add(
  'get',
  '/manager/reports/wait-times',
  'manager',
  'reports',
  'waitReport',
  'empty',
  'Thời gian chờ phần thực giao',
  'Chỉ dòng có giao hiệu lực trong đơn completed; từ nhận đơn đến lần giao hiệu lực cuối; phần bị loại không giả làm đã giao.',
);
