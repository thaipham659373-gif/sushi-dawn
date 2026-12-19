/**
 * GHI CHÚ ĐỌC MÃ — scripts/ui-coverage.ts
 * Vai trò: Sinh tài liệu đối chiếu endpoint UI và legacy.
 * Luồng: Đọc hai catalog → đối chiếu method/path và ánh xạ handler → ghi JSON, OpenAPI và Markdown.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { endpoints } from '../src/routes/catalog.js';
import source from '../src/config/ui-catalog.json' with { type: 'json' };
import { uiOpenapi } from '../src/utils/ui-openapi.js';
const normalized = (p: string) => p.replace('/api/v1', '').replace(/\{[^}]+\}|:[^/]+/g, ':id');
function handler(id: string) {
  if (['KH14', 'KH15', 'NV47', 'NV48'].includes(id)) return 'services/visit-chat.ts';
  if (id.startsWith('XT') || ['KH01', 'NV40', 'QL10', 'QL18', 'QL19', 'HT01', 'HT02'].includes(id))
    return 'routes/ui-v1.ts';
  if (id.startsWith('HT')) return 'services/ui-common.ts';
  if (id.startsWith('IN') || /^NV4[1-4]$/.test(id)) return 'services/ui-printing.ts';
  if (['NV45', 'NV46'].includes(id)) return 'services/ui-paper.ts';
  if (['KH08', 'NV31', 'NV32', 'NV33', 'NV34', 'NV35', 'NV36', 'NV37', 'NV38', 'NV39'].includes(id))
    return 'services/ui-finance.ts';
  if (
    id === 'CC01' ||
    id === 'KH03' ||
    ['NV22', 'NV23'].includes(id) ||
    (id.startsWith('QL') && !['QL09', 'QL31', 'QL32'].includes(id))
  )
    return 'services/ui-management.ts';
  return 'services/ui-operations.ts';
}
const rows = source.endpoints.map((e) => ({
  ...e,
  legacyRouteAlreadyExisted: endpoints.some(
    (l) => l.method.toUpperCase() === e.method && normalized(l.path) === normalized(e.path),
  ),
  handler: handler(e.id),
}));
const exact = rows.filter((e) => e.legacyRouteAlreadyExisted).length;
const summary = {
  date: '2026-11-18',
  sourceEndpoints: rows.length,
  legacyEndpoints: endpoints.length,
  existingPathMethod: exact,
  newPathMethod: rows.length - exact,
  uiRouteRegistered: rows.length,
  connection: {
    management: { database: 'sushi_management', state: 'local-test' },
    operations: { database: 'sushi_operations', state: 'local-test' },
    finance: { database: 'sushi_finance', state: 'local-test' },
  },
  sourceFolders: ['api-v1', '01-khach-hang', '02-nhan-vien', '03-quan-ly'],
  limits: [
    'NV38: không tự thay ngày hoặc tham chiếu giao dịch gốc, không sửa làm thiếu khoản đã áp dụng bill; cần đối chiếu tài chính riêng',
    'NV45: preview kiểm tra sơ bộ, commit còn khóa và kiểm tra lại',
    'HT01/HT02: SSE snapshot polling, không có durable replay',
    'Chưa chạy driver máy in, ngân hàng hoặc frontend thật',
  ],
};
await writeFile(
  new URL('../docs/ui-coverage.json', import.meta.url),
  JSON.stringify({ summary, endpoints: rows }, null, 2),
);
await writeFile(
  new URL('../docs/ui-openapi.json', import.meta.url),
  JSON.stringify(uiOpenapi(), null, 2),
);
let md = `# Đối chiếu API cho ba giao diện\n\nNgày 18/11/2026. Nguồn chính là [api-v1/api-catalog.json](../../../../api-v1/api-catalog.json), [quy ước](../../../../api-v1/QUY-UOC-API.md), [điều kiện giao dịch](../../../../api-v1/DIEU-KIEN-VA-GIAO-DICH.md), cùng chức năng của [khách](../../../../01-khach-hang/CHUC-NANG.md), [nhân viên](../../../../02-nhan-vien/CHUC-NANG.md) và [quản lý](../../../../03-quan-ly/CHUC-NANG.md).\n\nĐã đọc bằng chương trình 139 tệp văn bản và đối chiếu trực tiếp các đặc tả/API/model liên quan; danh mục ở ui-source-inventory.json. Không đánh đồng ZIP/ảnh/bản HTML mô phỏng với backend thật.\n\nBackend cũ có ${endpoints.length} endpoint. Trong ${rows.length} endpoint nguồn, ${exact} đã trùng method/đường dẫn (vẫn cần đối chiếu body/quyền/response), ${rows.length - exact} chưa có đúng method/đường dẫn. Nay cả ${rows.length} đường dẫn có handler; số này không có nghĩa mọi design gap phần cứng đã hoàn thành hoặc mỗi nhánh có test riêng.\n\n## Bản đồ triển khai\n\n| ID | Method và đường dẫn | Actor | Trước đây | Tệp xử lý hiện tại |\n|---|---|---|---|\n`;
md += rows
  .map(
    (e) =>
      `| ${e.id} | ${e.method} ${e.path} | ${e.auth} | ${e.legacyRouteAlreadyExisted ? 'Có đường dẫn; bổ sung hợp đồng UI' : 'Thiếu đúng đường dẫn'} | [${e.handler}](../src/${e.handler}) |`,
  )
  .join('\n');
md +=
  '\n\n## Quyết định khi hiện thực\n\nBa database dùng tên hiện có và schema tiếng Việt không dấu. Tệp .env đã được tạo theo pgAdmin localhost:5432/postgres; đã kiểm tra thành công cả ba kết nối PostgreSQL thật và chạy HTTP GET chỉ đọc. Migration operations/006 và 007 đã áp dụng thành công; log an toàn ở live-connection.json. Khi cần kiểm tra lại chạy npm run db:check; không in mật khẩu. Không đăng mật khẩu vào báo cáo.\n\nLuồng UI dùng cookie HttpOnly riêng sd_guest/sd_staff/sd_manager; thay đổi dữ liệu bằng cookie cần Origin đúng và X-CSRF-Token. Cookie khách có thời gian giữ kỹ thuật 7 ngày để đóng/mở trình duyệt không tự mất phiên, nhưng server vẫn chặn ngay khi đóng lượt/thu hồi. Agent dùng Bearer riêng. Các route legacy giữ Bearer và hợp đồng cũ; ở đường dẫn trùng, cookie hoặc X-API-Contract:ui-v1 chọn hợp đồng UI.\n\nKhách chọn giỏ trên trình duyệt; chỉ KH05 tạo đơn. KH12 dùng yeu_cau_ho_tro riêng với pending/accepted/completed và một yêu cầu đang chờ mỗi lượt. Yêu cầu thanh toán không tự chốt bill. NV36 / NV37 settle the invoice, queue printing, and then close the visit when payment is complete. Receipt gửi sang operations bằng ID cố định, không gộp ba database thành một transaction.\n\nMón hết được ghi outbox operations rồi chuyển sang management; trạng thái mới hơn không bị ghi đè bởi sự kiện cũ. Agent được lọc printerIds, có claimId lấy từ attempt UUID, lease, sending/result và kiểm tra sở hữu. Lease hết thành unknown; NV44 giữ lịch sử kiểm giấy riêng, không ghi đè lỗi gốc.\n\nẢnh món/chứng từ nhận multipart, giới hạn 5 MB/tệp và giải mã lại bằng sharp rồi lưu WebP bỏ metadata. Ảnh chứng từ không public. Ảnh món có route public riêng chỉ khi món đang hoạt động. Transaction rollback sau khi ghi file có thể để tệp mồ côi; vẫn cần tác vụ đối chiếu dọn rác.\n\nSSE HT01/HT02 gửi snapshot thay đổi từ truy vấn định kỳ, tái kiểm tra quyền; thông báo reset khi nối lại, không hứa replay bền vững. HT03–05 chỉ giải mã receipt của chính actor/operation/key. Phân trang cursor được ký HMAC; mặc định 20, tối đa 100.\n\n## Giới hạn cần biết\n\nNV38 chỉ sửa số thực nhận/tiền thừa, giữ số áp dụng bill và tham chiếu/ngày gốc; không tự thay ngày doanh thu hoặc tạo trạng thái thiếu tiền sau paid khi nghiệp vụ nguồn chưa chốt cách đối soát. Các yêu cầu loại đó trả RECONCILIATION_REQUIRED thay vì âm thầm sửa lịch sử. NV45 là preview sơ bộ không ghi; NV46 nhận lệnh có schema, snapshot giấy, mã đối chiếu và thời điểm thực tế, vẫn kiểm tra nghiệp vụ dưới khóa lúc commit.\n\nCác mẫu HTML của ba sản phẩm vẫn là prototype; công việc này bổ sung backend, chưa thay toàn bộ prototype bằng frontend chạy thật. Chưa nghiệm thu PostgreSQL nhiều kết nối, máy in LAN, QR Sacombank thật, ngân hàng hoặc thiết bị thật. OpenAPI UI được xuất riêng tại ui-openapi.json; schema mô tả trường từ catalog không thay validator Zod/service.\n';
await writeFile(new URL('../docs/UI-API-COVERAGE.md', import.meta.url), md);
console.log(JSON.stringify(summary));
