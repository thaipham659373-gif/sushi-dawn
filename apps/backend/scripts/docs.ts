/**
 * GHI CHÚ ĐỌC MÃ — scripts/docs.ts
 * Vai trò: Sinh tài liệu API legacy từ mã khai báo.
 * Luồng: Đọc catalog/schema → tạo mô tả trường và endpoint → ghi API.md và OpenAPI vào docs.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { endpoints } from '../src/config/legacy-catalog.js';
import { schemas } from '../src/validators/schemas.js';
import { jsonSchema, openapi } from '../src/utils/openapi.js';
const folder = new URL('../docs/', import.meta.url);
// Hàm Model xử lý từng action: đọc bảng trong src/models/shared/run.ts (service → { action: XModel.hàm }).
const runText = await readFile(new URL('../src/models/shared/run.ts', import.meta.url), 'utf8');
const modelFile = new Map(
  [...runText.matchAll(/import \* as (\w+) from '\.\.\/([\w-]+\.model)\.js'/g)].map((m) => [
    m[1],
    m[2],
  ]),
);
const actionModel = new Map<string, { fn: string; file: string }>();
let section = '';
for (const line of runText.split('\n')) {
  const head = line.match(/^\s+(operations|finance|management|printing|reports): \{/);
  if (head) section = head[1];
  const entry = line.match(/^\s+(\w+): (\w+Model)\.(\w+),/);
  if (section && entry && modelFile.has(entry[2]))
    actionModel.set(`${section}.${entry[1]}`, {
      fn: `${entry[2]}.${entry[3]}`,
      file: `src/models/${modelFile.get(entry[2])}.ts`,
    });
}
await mkdir(folder, { recursive: true });
const descriptions: Record<string, string> = {
  username: 'Tên đăng nhập, chuẩn hóa chữ thường.',
  password: 'Mật khẩu; không ghi vào log hoặc gửi lại response.',
  displayName: 'Tên hiển thị của tài khoản.',
  role: 'staff vận hành quán; manager cấu hình và báo cáo, không kế thừa staff.',
  active: 'Cho phép sử dụng; false giữ dữ liệu lịch sử thay vì xóa.',
  groupId: 'UUID nhóm món đang hoạt động trong management.',
  name: 'Tên hiển thị, không được rỗng.',
  description: 'Mô tả hiển thị, có thể null theo schema.',
  portionSpec: 'Quy cách một phần; tên và quy cách được chụp khi gửi đơn.',
  imageStorageKey: 'Khóa ảnh tùy chọn; null để bỏ metadata ảnh. Không phải upload file.',
  sortOrder: 'Thứ tự tăng dần trong danh sách.',
  available: 'Còn/hết tạm thời, khác trạng thái ngừng bán.',
  adultCount: 'Số vé người lớn tạo thêm trong thao tác.',
  childCount: 'Số vé trẻ em tạo thêm trong thao tác.',
  packageMinutes: 'Gói buffet 60 hoặc 90 phút, dùng chung cả lượt.',
  ticketIds: 'Các UUID vé đúng lượt, không trùng.',
  ageCategory: 'Nhóm tuổi sửa lại; hệ thống ghi audit và tính phí tương ứng.',
  reason: 'Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại.',
  minutes: 'Gia hạn 30 hoặc 60 phút.',
  guestsLeft: 'Phải true: nhân viên xác nhận khách thực tế đã rời bàn.',
  note: 'Ghi chú đơn hoặc món, không phải câu lệnh.',
  items: 'Các dòng món hoặc quyết định; xem schema lồng bên dưới.',
  dishId: 'UUID món trong management, phải hoạt động và còn đặt được.',
  contentVersion: 'Phiên bản món đã xem; lệch phiên bản bị từ chối để khách tải lại.',
  quantity: 'Số phần nguyên, hoặc số giao hiệu lực mới khi sửa.',
  itemId: 'UUID dòng order_items trong đơn đang duyệt.',
  bankName: 'Tên ngân hàng do quán cung cấp.',
  accountNumber: 'Số tài khoản thật do quán cấu hình; không công khai trên web khách.',
  accountHolder: 'Chủ tài khoản nhận tiền.',
  method: 'Chọn cash hoặc bank_transfer khi chốt, giữ cùng phương thức khi thu bù.',
  bankAccountId: 'Bắt buộc với bank_transfer, UUID tài khoản đang hoạt động.',
  receivedAmount: 'Số đồng thực nhận đã đối chiếu, dạng chuỗi chữ số để tránh lỗi số thực.',
  verified: 'Phải true: nhân viên chịu trách nhiệm xác minh tiền thực nhận.',
  bankReference: 'Mã giao dịch ngân hàng; không trùng cùng tài khoản nhận/hoàn.',
  evidence: 'Ảnh giao dịch dạng base64 thuần, tối đa 5 MB sau giải mã; không kèm data URL.',
  mediaType: 'image/png, image/jpeg hoặc image/webp; kiểm tra chữ ký đầu tệp.',
  base64: 'Dữ liệu ảnh mã hóa base64, lưu riêng ngoài thư mục public.',
  amount: 'Tiền đồng dạng chuỗi số; có giới hạn số có thể hoàn.',
  kind: 'sale_reduction giảm doanh thu; excess_change hoàn tiền thừa.',
  printerId: 'UUID máy in đang hoạt động trong operations.',
  status: 'Kết quả in; unknown khi không chắc, failed_safe chỉ nếu chưa gửi byte.',
  bytesSent: 'Số byte đã gửi, chuỗi số nguyên không âm.',
  detail: 'Mô tả lỗi/kiểm tra của agent.',
  versionCode: 'Mã phiên bản chính sách không trùng.',
  effectiveAt: 'Thời điểm bắt đầu hiệu lực, ISO 8601 kèm múi giờ.',
  childUnderAge: 'Mốc tuổi được tính trẻ em trong snapshot.',
  childPayPercent: 'Tỷ lệ giá trẻ em; tám mức giá phải khớp tỷ lệ này.',
  rates: 'Đủ 8 tổ hợp package 60/90 hoặc extension 30/60 × adult/child.',
  promotions: 'Các cửa sổ ưu đãi [startsAt,endsAt), đủ 4 người miễn một vé.',
  startsAt: 'Đầu khoảng ưu đãi (bao gồm).',
  endsAt: 'Cuối khoảng ưu đãi (không bao gồm), sau startsAt.',
  age: 'Nhóm giá adult/child.',
  code: 'Mã bàn hoặc máy in, không được rỗng.',
};
function fields(s: any, prefix = ''): string[] {
  if (s.anyOf) {
    return s.anyOf.flatMap((v: any) => fields(v, prefix));
  }
  if (s.type === 'object')
    return Object.entries(s.properties ?? {}).flatMap(([k, v]: any) => {
      const name = prefix ? prefix + '.' + k : k;
      return [
        `| \`${name}\` | ${v.type ?? (v.anyOf ? 'union' : 'literal')} | ${(s.required ?? []).includes(k) ? 'Có' : 'Không / mặc định'} | ${descriptions[k] ?? 'Theo schema chi tiết bên dưới.'} |`,
        ...(v.type === 'object' || v.type === 'array' ? fields(v, name) : []),
      ];
    });
  if (s.type === 'array') return fields(s.items, prefix + '[]');
  return [];
}
const header = `> **Ghi chú đọc file:** Tài liệu API legacy được sinh từ config/legacy-catalog.ts và schema. Tra endpoint → xem quyền, đầu vào/đầu ra → mở hàm Model tương ứng; khi cần cập nhật tài liệu dùng scripts/docs.ts.\n\n# Tài liệu từng API Sushi Dawn\n\nDatabase vật lý đã chuyển sang tiếng Việt không dấu; JSON API và tên miền nghiệp vụ trong mô tả giữ tương thích. Xem [DATABASE-VI.md](DATABASE-VI.md) và [DATABASE-NAMES.md](DATABASE-NAMES.md).\n\nĐược sinh từ catalog đang dùng để đăng ký route. Tiền bigint truyền dạng chuỗi, thời gian ISO 8601. Tiền tố chung là \`/api/v1\`. Bearer token có ba loại: account, device, agent; không dùng thay thế nhau. manager và staff tách quyền. Không truyền UUID tài khoản để giả làm người đăng nhập.\n\nGET hỗ trợ limit (mặc định 50, tối đa 200), offset (mặc định 0); endpoint đơn tài nguyên có thể bỏ qua phân trang. Tất cả response JSON dùng {data,requestId}, lỗi dùng {error:{code,message,details?},requestId}; ảnh chứng từ trả binary. Chỉ gửi các trường schema cho phép, trường lạ bị từ chối.\n\nThao tác ghi yêu cầu Idempotency-Key UUID mới cho mỗi hành động; retry cùng hành động dùng lại key và nội dung. Ngoại lệ login/logout/dispatch không yêu cầu key. Receipt được mã hóa AES-256-GCM để không lưu token/mật khẩu/chứng từ thô trong biên nhận. Chưa có tác vụ tự xóa receipt: không đổi khóa mã hóa tùy tiện khi còn cần retry dữ liệu cũ.\n\nHTTP 400 sai dữ liệu; 401 thiếu/hỏng/hết phiên; 403 sai vai trò, sai lượt hoặc sai mạng; 404 không có tài nguyên; 409 sai trạng thái hoặc key bị dùng khác nội dung; 429 quá giới hạn; 503 readiness lỗi database. POST tạo account/group/dish/policy/table/visit/order/bank/printer/agent trả 201; các thao tác khác trả 200.\n\n`;
let md =
  header +
  '## Danh mục\n\n| Method | Đường dẫn | Quyền | Mục đích |\n|---|---|---|---|\n' +
  endpoints
    .map((e) => `| ${e.method.toUpperCase()} | \`${e.path}\` | ${e.permission} | ${e.summary} |`)
    .join('\n') +
  '\n';
for (const e of endpoints) {
  const schema = jsonSchema(schemas[e.schema]);
  const model = actionModel.get(`${e.service}.${e.action}`);
  const file = e.service === 'system' ? 'src/controllers/legacy.controller.ts' : (model?.file ?? 'src/models/shared/run.ts');
  const where = model
    ? `, hàm \`${model.fn}\` (action \`${e.action}\`)`
    : `, action \`${e.action}\``;
  const params = [...e.path.matchAll(/:([A-Za-z]+)/g)].map((m) => m[1]);
  md += `\n## ${e.method.toUpperCase()} /api/v1${e.path}\n\n**${e.summary}.** ${e.detail}\n\nQuyền: \`${e.permission}\`. Xử lý tại [${file}](../${file})${where}; đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema \`${e.schema}\`.\n\n${params.length ? 'Tham số đường dẫn: ' + params.map((p) => '`' + p + '` (UUID)').join(', ') + '.' : 'Không có tham số đường dẫn.'} ${e.method === 'get' ? 'Không có request body.' : 'Request body phải là JSON; với schema empty gửi `{}`.'}\n\n`;
  const rows = fields(schema);
  if (e.method !== 'get' && rows.length)
    md +=
      '| Trường | Kiểu | Bắt buộc | Giải thích |\n|---|---|---|---|\n' + rows.join('\n') + '\n\n';
  if (e.method !== 'get')
    md +=
      'Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):\n\n```json\n' +
      JSON.stringify(schema, null, 2) +
      '\n```\n';
  const response: Record<string, string> = {
    live: 'data={status:"ok"}.',
    ready: 'data={status:"ready"}; lỗi database trả 503.',
    login:
      'data={token,expiresInSeconds,account:{id,displayName,role}}. Token chỉ trả cho người đăng nhập.',
    me: 'data={id,username,display_name,role}.',
    logout: 'data={loggedOut:true}.',
    accounts:
      'data là mảng {id,username,display_name,role,active,created_at}, không có password_hash.',
    createAccount: 'data={id,username,display_name,role,active}.',
    accountStatus: 'data={id,updated:true}.',
    password: 'data={id,updated:true}.',
    menu: 'data là mảng món {id,name,description,portion_spec,portion_unit,content_version,available,image_storage_key,group_name}. content_version dùng lại trong request gửi đơn.',
    openVisit:
      'data={visit,tickets}; visit có id,opened_at,order_deadline,policy_snapshot,current_package_minutes; tickets là các vé đã tạo với ticket_no,age_category,initial_amount_vnd.',
    visit:
      'data={id,dining_table_id,status,current_package_minutes,opened_at,order_deadline,closed_at}.',
    tables: 'data là mảng bàn, kèm visit_id và order_deadline của lượt mở nếu có.',
    visits: 'data là mảng dòng visits, phân trang theo opened_at.',
    tickets: 'data là mảng vé trong lượt; vé vô hiệu/rời vẫn giữ trong lịch sử.',
    addGuests:
      'data là mảng vé mới tạo, mỗi phần tử chứa id,ticket_no,age_category,initial_amount_vnd.',
    depart: 'data={departed:[ticketId,...]}.',
    correctTicket: 'data={id,ageCategory}.',
    invalidateTicket: 'data={id,invalidated:true}.',
    handlePaymentRequest: 'data là yêu cầu với status=handled,handled_at,handled_by.',
    devices:
      'data là mảng {id,visit_id,joined_at,last_seen_at,revoked_at,revocation_reason}, không có hash.',
    revokeDevice: 'data={revoked:true}.',
    orders:
      'data là mảng orders; mỗi đơn có items, mỗi dòng có requested_quantity,approved_quantity,served,excluded_after và snapshot món.',
    createOrder:
      'data là order mới {id,visit_id,creator_session_id,status:"pending",note,received_at,...}.',
    cancelOrder: 'data là order sau hủy, có status=cancelled,cancelled_at,cancellation_reason.',
    approve:
      'data={id,status:"approved"|"rejected"}; phiếu bếp tạo cùng giao dịch nếu có lượng duyệt.',
    serve: 'data={orderId,items}; items có lượng giao và loại hiệu lực sau thao tác.',
    exclude: 'data={orderId,items}; phần bị loại giữ riêng excluded_after.',
    correctServing: 'data={orderId,items}; served đã tính correction mới nhất.',
    requestPayment:
      'data là payment_requests có id,visit_id,requester_session_id,status=open,requested_at.',
    paymentRequests: 'data là mảng yêu cầu thanh toán trong lượt.',
    history:
      'data={guestCorrections,timeChanges}, hai mảng có người thao tác, thời điểm và dữ liệu trước/sau.',
    bill: 'Nếu draft: data={status,visitId,items,total}. Nếu đã chốt: data={id,visitId,status,invoiceCode,totalDueVnd,paidInFullAt,items,payments,remainingVnd}. Không có bank_account_snapshot hoặc storage key.',
    checkout:
      'data là invoices đã chốt, có id,checkout_revision,total_due_vnd,pricing_snapshot,payment_method,status; nhân viên có thể nhận bank_account_snapshot nội bộ. Tổng bằng 0 được đánh dấu paid.',
    cancelCheckout: 'data={id,status:"draft"}; lịch sử invoice_items và invoice_events còn nguyên.',
    recordPayment:
      'data={payment,paidInFull,remainingVnd}; payment có received_amount_vnd,cash_change_vnd,applied_amount_vnd.',
    refund:
      'data là refund có id,payment_id,invoice_id,refund_kind,amount_vnd,method,reason,actual_refunded_at.',
    correctPayment:
      'data là payment_corrections với received_before_vnd/received_after_vnd,change_before_vnd/change_after_vnd,applied_before_vnd/applied_after_vnd,correction_no và reason; payment gốc không đổi.',
    provisional: 'data={id,status:"pending"}; id là outbox và sẽ là job ID sau dispatch.',
    paidBill: 'data={id,status:"pending"}; đây là yêu cầu in, không phải khoản thu mới.',
    closeVisit:
      'data là visits có status=closed,closed_at,closed_by; các phiên thiết bị bị thu hồi.',
    invoices: 'data là mảng {id,visit_id,invoice_code,status,total_due_vnd,paid_in_full_at}.',
    attachments:
      'data là mảng {id,payment_id,refund_id,media_type,byte_size,uploaded_at}. Dùng id gọi endpoint content.',
    createAgent: 'data={id,name,token}; token chỉ dùng cho agent, không phải tài khoản staff.',
    revokeAgent: 'data={id}.',
    jobs: 'data là mảng phiếu {id,order_id,invoice_id,document_type,status,safe_to_retry,created_at,finished_at}.',
    dispatch: 'data={delivered:n}; n là số outbox chuyển thành công trong lượt tối đa 20.',
    reprint: 'data={id,status:"queued"}; ID mới liên kết original_job_id.',
    claim:
      'data={job:null} nếu hết việc, hoặc {job,attempt:{id,attempt_no}}; job có document_snapshot để agent dựng phiếu.',
    sending: 'data={id,status:"sending"}.',
    printResult: 'data={id,status:"printed"|"failed"|"unknown"}.',
    revenue:
      'data là mảng {day,revenue_vnd,cash_in_vnd,cash_out_vnd}; tiền là chuỗi, ngày là ngày kinh doanh.',
    visitReport:
      'data là mảng {id,dining_table_id,opened_at,closed_at,table_seconds,participants}.',
    waitReport:
      'data là mảng {item_id,dish_name_snapshot,served_quantity,wait_seconds} cho lượng thực giao trong đơn completed.',
  };
  md +=
    '\nKết quả thành công: ' +
    (e.action === 'attachment'
      ? 'Nội dung ảnh binary có Content-Type theo metadata.'
      : (response[e.action] ??
        `data là ${['groups', 'dishes', 'policies', 'banks', 'printers'].includes(e.action) ? 'mảng dòng' : 'dòng đã tạo/cập nhật'} ${e.service === 'management' ? 'danh mục/chính sách trong management' : e.service === 'printing' ? 'cấu hình máy in trong operations' : 'ngân hàng trong finance'}, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.`)) +
    '\n\nLỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.\n';
}
md +=
  '\n## Nguồn và phạm vi\n\nĐối chiếu ba SQL gốc trong [modules](../../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/database/modules/README.md), [nghiệp vụ](../../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/requirements.md) và [TD08](../../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/thay-doi-2026-10-24-qr-thanh-toan.md). Đường dẫn này chỉ dùng khi giữ cấu trúc workspace hiện tại. Đọc README để biết các giới hạn chưa triển khai.\n';
await writeFile(
  new URL('API.md', folder),
  md +
    "\n## Fixed table QR and guest devices\n\nAll paths below are under /api/v1. UI responses are wrapped in data.\n\n| ID | Endpoint | Contract |\n|---|---|---|\n| QL32 | GET /manager/tables?limit=20 | Manager only. Returns paginated tables with id, code, name, active and hasOpenVisit. |\n| NV32 | POST /staff/visits/{visitId}/checkout | Empty JSON body; snapshots the current receiving account. |\n| QL25–QL26 | GET or PUT /manager/bank-account | PUT requires six-digit bankBin. |\n| QL31 | GET /manager/tables/{tableId}/qr | { tableCode, url }. Manager cookie. |\n| CC02 | GET /public/tables/{tableCode}/entry?k=... | entryState open or not_open. Unknown table or wrong key returns 404. |\n| KH01 | POST /guest/activations | Send tableCode, tableKey, guestName, phoneNumber, turnstileToken. Returns sd_guest and device { id, guestName, phoneNumber }. Wrong key returns 404, invalid identity 422, invalid Turnstile 403 TURNSTILE_FAILED, closed table 409 TABLE_NOT_OPEN. |\n| KH02 | GET /guest/current | Returns own device profile, visit, csrfToken and chatLastMessageAt. |\n| NV13 | GET /staff/visits/{visitId}/devices | Lists active devices first. Includes guest identity, timestamps, revocation reason, audit and orderCount. |\n| NV49 | PATCH /staff/device-sessions/{sessionId} | Send guestName and/or phoneNumber with Idempotency-Key. Invalid identity returns 422. Only an open visit permits edits. |\n| NV16 | POST /staff/device-sessions/{sessionId}/revocations | Send reason. Guest SSE emits session-ended. Rescanning creates a new session. |\n| NV17 | GET /staff/orders?deviceSessionId=... | Optional device filter. Staff orders, assistance and payment requests expose the originating device profile. |\n| NV36/NV37 | POST /staff/invoices/{invoiceId}/payments or /payment-confirmations | Full payment queues the receipt and attempts to close the visit. Response includes visitClosed and, on closing failure, visitCloseError. NV12 can retry closing. |\n| KH08/NV31/NV34 | Bill and print preview | guestInfo is { name, phoneNumber } for one distinct active number or { count }. Guest responses only expose their own phone. |\n| KH14/NV47 | Guest and staff chat | senderName in both. Staff sees guest phoneNumber and deviceSessionId. |\n\nNV02 no longer returns visitQr. NV14, NV15 and legacy activation and invitation endpoints return 404. KH01 rejects activationCode and visitQr. SSE HT01 adds chatLastMessageAt. HT02 exposes hasNewGuestMessage and chatLastMessageAt per table.\n\nSet TABLE_QR_SECRET, TURNSTILE_SECRET_KEY, and PUBLIC_WEB_URL before startup. List the three frontend origins in CORS_ORIGIN. For Cloudflare Tunnel configure CLOUDFLARE_TRUSTED_PROXIES=127.0.0.1,::1 and set STAFF_NETWORKS to the restaurant public IP CIDRs. Configure frontend fetch with credentials: 'include'. Apply database migrations before production.\n",
);
await writeFile(new URL('openapi.json', folder), JSON.stringify(openapi(), null, 2));
console.log(`Documented ${endpoints.length} endpoints`);
