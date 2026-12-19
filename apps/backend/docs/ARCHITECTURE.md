> **Ghi chú đọc file:** Kiến trúc MVC của backend và quy tắc bảo trì. Đọc trách nhiệm từng lớp → theo một yêu cầu đi qua các lớp → nắm quy tắc transaction → áp dụng khi thêm chức năng. Bản đồ chung cả backend lẫn frontend: [KIEN-TRUC-MVC.md](../../../KIEN-TRUC-MVC.md).

# Kiến trúc backend Sushi Dawn (MVC)

Backend là API JSON viết bằng Express + TypeScript, tổ chức theo đúng ba lớp **Model – View – Controller**. Phía trước có `routes/` (chọn controller) và `middlewares/` (kiểm tra trước khi vào controller). Giao diện HTML/React nằm ở `apps/frontend` và cũng chia theo cùng ba lớp đó.

| Lớp | Thư mục | Việc của lớp | Không được làm |
| --- | --- | --- | --- |
| **Model** | `models/` | Dữ liệu và quy tắc nghiệp vụ: truy vấn CSDL, transaction, tính tiền, kiểm tra trạng thái bàn / lượt / đơn / bill | Không biết HTTP (`req`, `res`, Express), không gọi Controller hay View |
| **View** | `views/` | Trình bày kết quả: JSON (`json.view.ts`), tệp ảnh (`file.view.ts`), luồng sự kiện SSE (`sse.view.ts`), lỗi (`error.view.ts`) | Không truy vấn CSDL, không gọi Model |
| **Controller** | `controllers/` | Nhận yêu cầu đã qua middleware, gọi Model, chọn View; đặt / xóa cookie đăng nhập | Không viết SQL, không chứa quy tắc tính tiền |
| Routes | `routes/` | Bảng đường dẫn → middleware → controller | Không xử lý dữ liệu, không gọi Model / View |
| Middlewares | `middlewares/` | Bảo vệ HTTP, xác thực, CSRF, Idempotency-Key, giới hạn tốc độ, nhận tệp, bắt lỗi | Không có nghiệp vụ gọi món / thanh toán |
| Hỗ trợ | `config/`, `validators/`, `utils/` | Cấu hình và danh mục API, schema Zod, hàm tiện ích (tiền, mã hóa, cookie, OpenAPI) | Không gọi Model, Controller, View |

Các quy tắc trên được kiểm tra tự động bởi `tests/architecture.test.ts` (xem mục cuối).

## Một yêu cầu đi qua các lớp

Ví dụ: nhân viên bấm **Chốt bill** → `POST /api/v1/staff/visits/{visitId}/checkout` (mã NV32).

```
server.ts → app.ts                       mở 3 CSDL, tạo ứng dụng Express
  middlewares/http.ts                    helmet, CORS, X-Request-Id, giới hạn 300 yêu cầu/phút, đọc JSON
  routes/index.ts → routes/ui.routes.ts  mã NV32 → StaffBillController.checkout
  middlewares/ui-request.ts              cookie sd_staff hợp lệ? đúng mạng quán? Origin + CSRF? Idempotency-Key?
                                         → gói "ngữ cảnh" (UIContext) vào res.locals.ctx
  controllers/ui.controller.ts           respond(): chạy hàm controller với ngữ cảnh
    controllers/staff/bill.controller.ts checkout(x) → InvoiceModel.checkoutFromStaff(x)
      models/invoice.model.ts            khóa lượt (operations) → tính bill → ghi hoa_don (finance) → biên nhận
  views/json.view.ts                     renderUi(): đổi tên trường sang camelCase, gắn ETag → { data, meta }
(lỗi ở bất kỳ bước nào → middlewares/error.ts → views/error.view.ts → application/problem+json)
```

API cũ dùng Bearer token đi đường tương tự: `routes/legacy.routes.ts` → `middlewares/legacy-request.ts` → `controllers/legacy.controller.ts` → hàm Model theo tên thao tác (`models/shared/run.ts`) → `views/json.view.ts` (`renderLegacy`).

## Trách nhiệm từng thư mục

| Đường dẫn | Nội dung |
| --- | --- |
| `server.ts`, `app.ts` | Khởi động; ghép middleware → routes → 404 → bắt lỗi |
| `config/env.ts` | Đọc và kiểm tra biến môi trường |
| `config/ui-catalog.json` | Danh mục 114 API giao diện (mã, phương thức, đường dẫn, quyền, mã trả về) |
| `config/legacy-catalog.ts` | Danh mục API cũ (Bearer token) |
| `routes/index.ts` | Gắn tài liệu OpenAPI, API giao diện, rồi API cũ (thứ tự phải giữ) |
| `routes/ui.routes.ts` | Bảng `HANDLERS`: mỗi mã API (KH01, NV32, QL18...) → một hàm controller |
| `routes/legacy.routes.ts` | Mỗi dòng của `legacy-catalog` → `legacy.controller` |
| `middlewares/http.ts` | Lớp bảo vệ HTTP chung |
| `middlewares/ui-request.ts`, `legacy-request.ts` | Chuẩn bị ngữ cảnh cho hai loại API |
| `middlewares/auth.ts` | Tìm người gọi theo token (máy khách / máy in / tài khoản), kiểm tra mạng nhân viên |
| `middlewares/upload.ts` | Nhận tệp multipart (ảnh món, ảnh chứng từ) |
| `middlewares/guest-rate-limit.ts`, `cloudflare-ip.ts`, `error.ts` | Giới hạn ghi của khách, IP thật sau Cloudflare, chuyển lỗi sang View |
| `controllers/ui.controller.ts` | `respond()`: chạy hàm controller rồi đưa kết quả cho View JSON |
| `controllers/auth`, `guest`, `chat`, `public`, `event`, `print-agent` | Đăng nhập; web khách; chat; trang công khai + ảnh món; luồng sự kiện SSE; chương trình in |
| `controllers/staff/*` | Web nhân viên: bàn & lượt, đơn & giao món, yêu cầu hỗ trợ / thanh toán, bill & thu tiền, in |
| `controllers/manager/*` | App quản lý: báo cáo, bill, thực đơn, chính sách giá, tài khoản nhận tiền, nhân viên, bàn & QR |
| `controllers/legacy.controller.ts`, `docs.controller.ts` | API cũ; tài liệu OpenAPI |
| `models/db.ts`, `row-names.ts` | Kết nối 3 CSDL, transaction; đổi tên bảng / cột tiếng Việt sang tên trong code |
| `models/shared/context.ts` | Ngữ cảnh một yêu cầu, biên nhận chống ghi trùng, khóa lượt, phân trang |
| `models/shared/run.ts` | Bảng "tên thao tác → hàm Model" cho API cũ |
| `models/*.model.ts` | Mỗi tệp một nhóm dữ liệu: `table`, `visit`, `ticket`, `device`, `order`, `request`, `chat`, `menu`, `invoice`, `payment`, `paper`, `print`, `report`, `policy`, `account`, `bank-account`, `customer`, `file-storage`, `receipt` |
| `views/*.view.ts` | JSON, tệp, SSE, lỗi |
| `validators/` | Schema Zod cho dữ liệu gửi lên |
| `utils/` | Tiền (BigInt), ngày kinh doanh, mã hóa, cookie, chữ ký CSRF / con trỏ trang, ETag, xử lý ảnh, VietQR, sinh OpenAPI |

## Quy tắc transaction phải giữ

- Hàm Model nghiệp vụ sở hữu phạm vi transaction: `x.db.operations.transaction(async (c) => ...)`. Hàm truy vấn phụ trong Model nhận đúng `c` đó, không thay bằng `x.db.operations` (đó là pool, có thể chạy trên kết nối khác).
- Giữ thứ tự khóa lượt ở operations trước khi cập nhật finance. Ba CSDL không phải một transaction phân tán nguyên tử.
- Biên nhận chống ghi trùng (`receipt` trong `models/shared/context.ts`) phải nằm trong cùng transaction với thao tác được bảo vệ; giữ phạm vi người gọi / thao tác / khóa và hash nội dung.
- Giữ `FOR UPDATE`, advisory lock, `SKIP LOCKED` và điều kiện phiên bản / ETag: chúng chống thao tác đồng thời.
- Outbox chỉ đánh dấu đã chuyển sau khi phía nhận ghi thành công.
- SQL động chỉ chọn tên bảng / cột / thứ tự từ các nhánh cố định; dữ liệu người dùng luôn truyền qua tham số `$1`, `$2`...

## Thêm một API mới

1. Khai báo API trong `config/ui-catalog.json` (mã, phương thức, đường dẫn, quyền, mã trả về).
2. Viết hàm trong `models/<nhóm>.model.ts`: kiểm tra dữ liệu (schema ở `validators/` nếu dùng lại), quy tắc nghiệp vụ, transaction, SQL.
3. Viết hàm controller trong `controllers/<khu>/<nhóm>.controller.ts`: nhận ngữ cảnh, gọi Model, trả dữ liệu thô (hoặc tự chọn View nếu trả tệp / cookie / SSE).
4. Thêm mã API vào bảng `HANDLERS` của `routes/ui.routes.ts`.
5. Thêm test nếu đổi hành vi; chạy các lệnh kiểm tra bên dưới.

## Chạy và kiểm tra

Chạy từ thư mục gốc `my-system`:

```powershell
npm run typecheck
npm test
npm run build
npm run dev
```

`npm test` gồm kiểm thử nghiệp vụ với PGlite và `tests/architecture.test.ts`. Test kiến trúc báo lỗi khi:

- có lệnh gọi CSDL hoặc câu SQL nằm ngoài `models/`;
- một lớp import ngược chiều (ví dụ Model import Controller / View / Express, View import Model, Routes gọi Model / View, Controller import Routes / Middlewares);
- tệp đặt tên sai quy ước: `models/*.model.ts` (trừ `db.ts`, `row-names.ts`, `shared/`), `controllers/**/*.controller.ts`, `views/*.view.ts`, `routes/*.routes.ts` (trừ `index.ts`).

Cấu hình môi trường, cổng, ba CSDL và migration không đổi do sắp xếp lại mã. Không cần reset, seed lại hoặc chạy migration để áp dụng thay đổi này. Khi triển khai bản đã build, thay toàn bộ `dist` (thư mục cũ có `services/`, `repositories/` không còn dùng).

## Giới hạn đã biết

Chat lưu trong bộ nhớ tiến trình; SSE hỏi lại trạng thái mỗi 2 giây và không phát lại sự kiện đã lỡ; kiểm thử PGlite không thay được kiểm thử PostgreSQL nhiều kết nối, máy in thật hay tải thật.
