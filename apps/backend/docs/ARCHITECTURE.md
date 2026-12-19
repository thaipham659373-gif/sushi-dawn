> **Ghi chú đọc file:** Hướng dẫn kiến trúc MVC mở rộng và nguyên tắc bảo trì. Đọc trách nhiệm từng lớp → theo luồng request → nắm quy tắc transaction → áp dụng khi thêm chức năng.

# Kiến trúc backend Sushi Dawn

Backend tổ chức theo MVC mở rộng với service và repository. Đây là API JSON: controller nhận HTTP, service xử lý nghiệp vụ, repository truy cập PostgreSQL, model mô tả dữ liệu; `views/json.ts` định dạng phản hồi API. Giao diện HTML/React nằm ở `apps/frontend`, không cần thêm template HTML vào backend.

## Luồng xử lý

1. `server.ts` kiểm tra cấu hình, mở ba kết nối database, chạy HTTP và worker outbox.
2. `app.ts` ghép middleware, API router và middleware lỗi.
3. `routes/index.ts` đăng ký tài liệu API, UI contract rồi API legacy. Thứ tự này phải được giữ vì có endpoint trùng đường dẫn.
4. Controller xác thực yêu cầu, kiểm tra tham số/CSRF, nhận file và gọi service.
5. Service kiểm tra quy tắc nghiệp vụ, điều phối transaction và gọi repository bằng đúng connection đang sử dụng.
6. Repository thực thi SQL có tham số. Controller trả JSON, file hoặc SSE phù hợp với hợp đồng API.

## Trách nhiệm từng thư mục

| Thư mục | Trách nhiệm | Không đặt ở đây |
| --- | --- | --- |
| `models/` | Kiểu Account, Visit, Order, Invoice; Actor, Context; giao diện database và endpoint | Express handler, SQL, mở pool |
| `routes/` | Đăng ký method/path và nối controller; danh mục endpoint legacy | Xử lý nghiệp vụ, đọc/ghi database |
| `controllers/` | Chuyển yêu cầu HTTP thành lời gọi service; trả status, cookie, JSON, ảnh, SSE | SQL và quy tắc tính tiền |
| `services/` | Quy tắc nghiệp vụ, phân quyền nghiệp vụ, transaction, gọi repository và xử lý storage | `req`/`res` Express, SQL trực tiếp |
| `repositories/` | SQL và adapter PostgreSQL; chuẩn hóa tên trường database | Express, điều phối nghiệp vụ, tự tạo transaction cho từng truy vấn |
| `views/` | Định dạng phản hồi API JSON | Truy cập database, thay đổi nghiệp vụ |
| `middlewares/` | HTTP security, rate limit, cookie, multipart và chuyển lỗi | Nghiệp vụ gọi món/thanh toán |
| `validators/` | Schema Zod cho dữ liệu đầu vào | SQL, thao tác HTTP |
| `utils/` | Hàm hỗ trợ tiền, mã hóa, CIDR, serialize, VietQR, OpenAPI | Tạo phiên hoặc ghi giao dịch |
| `config/` | Đọc/kiểm tra môi trường, danh mục hợp đồng UI | Bí mật hardcode |

Các model dùng tên trường sau khi `repositories/row-names.ts` chuẩn hóa. Kiểu cụ thể đã có cho các thực thể chính; những projection truy vấn và payload cũ vẫn dùng `Row` linh hoạt. Đây chưa phải quá trình loại bỏ toàn bộ `any` khỏi dự án.

## Tìm mã theo nghiệp vụ

| Nghiệp vụ | Service | Repository |
| --- | --- | --- |
| Xác thực token | `authentication.ts` | `auth.repository.ts` |
| Phiên nhân viên/quản lý | `account-session.ts`, `management.ts` | `account-session.repository.ts`, `management.repository.ts` |
| Vào bàn bằng QR | `guest-session.ts`, `customer.ts` | `guest-session.repository.ts` |
| Bàn, lượt, vé, đặt/duyệt/giao món | `operations.ts`, `ui-operations.ts` | `operations.repository.ts`, `ui-operations.repository.ts` |
| Tài khoản, thực đơn, chính sách | `management.ts`, `ui-management.ts` | Các repository cùng tên |
| Hóa đơn, thu/hoàn tiền | `finance.ts`, `ui-finance.ts` | Các repository cùng tên |
| Ảnh món, chứng từ | `media.ts`, `image.ts`, `storage.ts`, `system.ts` | `media.repository.ts`, `storage.repository.ts`, `system.repository.ts` |
| In và chuyển outbox | `printing.ts`, `ui-printing.ts`, `menu-outbox.ts` | Các repository cùng tên |
| Báo cáo | `reports.ts`, `ui-management.ts` | `reports.repository.ts`, `ui-management.repository.ts` |
| Đối chiếu giấy | `ui-paper.ts` | `ui-paper.repository.ts` |
| Chat trong lượt | `visit-chat.ts` | `visit-chat.repository.ts` |
| Idempotency và khóa lượt | `context.ts`, `ui-common.ts` | Các repository cùng tên |

`services/legacy.ts` điều phối service theo danh mục API cũ. Các file `ui-*.ts` giữ adapter nghiệp vụ của hợp đồng UI; không phải là thành phần giao diện React. Controller UI chọn adapter phù hợp theo ID endpoint như KH, NV, QL, IN.

## Quy tắc transaction phải giữ

- Service sở hữu phạm vi transaction. Repository nhận `Connection` từ service, không gọi `connectDatabases()` và không mở pool riêng.
- Khi service ở trong `db.operations.transaction(async c => ...)`, truyền chính `c` vào repository cần dùng cùng transaction. Không thay bằng `db.operations` vì đó là pool, có thể chạy trên kết nối khác.
- Giữ nguyên thứ tự khóa lượt tại operations trước khi cập nhật finance. Không coi ba database là một transaction phân tán nguyên tử.
- Biên nhận chống ghi trùng phải nằm trong cùng transaction với thao tác được bảo vệ. Giữ nguyên phạm vi actor/action/key và hash nội dung.
- Giữ `FOR UPDATE`, advisory lock, `SKIP LOCKED` và các điều kiện phiên bản/ETag. Chúng bảo vệ thao tác đồng thời, không phải chi tiết có thể bỏ khi dọn SQL.
- Outbox chỉ đánh dấu đã chuyển sau khi phía nhận ghi thành công. Việc chuyển repository không thay đổi worker hoặc quy tắc retry.
- SQL động chỉ chọn tên bảng/cột/thứ tự từ các nhánh cố định trong repository. Dữ liệu người dùng vẫn truyền qua tham số `$1`, `$2`, ...

## Thêm hoặc sửa chức năng

1. Xác định endpoint và quyền trong catalog hiện có; không tự thay đổi hợp đồng frontend.
2. Khai báo schema đầu vào trong `validators/`, kiểu dữ liệu dùng chung trong `models/` nếu cần.
3. Viết truy vấn trong repository theo nghiệp vụ. Tên hàm phải mô tả thao tác; truyền connection và tham số, không truyền chuỗi SQL từ controller/service.
4. Viết quy tắc và transaction ở service; ưu tiên dùng lại `receipt`, `lockVisit`, `assertMutable` khi phù hợp.
5. Controller chỉ xử lý phần HTTP và gọi service. Route chỉ đăng ký controller.
6. Bổ sung kiểm thử nghiệp vụ nếu có thay đổi hành vi; chạy các kiểm tra bên dưới.

## Chạy và kiểm tra

Chạy từ thư mục gốc `my-system`:

```powershell
npm run typecheck
npm test
npm run build
npm run dev
```

Frontend vẫn chạy bằng `npm run dev:frontend`. Cấu hình môi trường, cổng, ba database và lệnh migration không thay đổi do tái cấu trúc. Không cần reset, seed lại hoặc chạy migration chỉ để áp dụng thay đổi cấu trúc mã này.

`npm test` có kiểm thử nghiệp vụ với PGlite và `tests/architecture.test.ts` để ngăn SQL quay lại route/controller/service, ngăn service/repository phụ thuộc lớp HTTP. Nếu `TEST_DATABASE_MODE=postgres`, bộ test sử dụng các database đã cấu hình; chỉ dùng database thử riêng trong chế độ này.

Khi triển khai bản đã build, cập nhật toàn bộ `dist` của phiên bản mới rồi khởi động lại tiến trình backend theo quy trình triển khai của hệ thống. Đảm bảo các thư mục mới như `models`, `views` và repository đã được đóng gói. Không xóa storage hoặc database khi cập nhật mã.

## Phạm vi thay đổi

Lần tái cấu trúc này giữ hợp đồng UI/legacy, trạng thái HTTP, cookie/CSRF, schema database, nghiệp vụ và cơ chế outbox. Một số đường dẫn xuất type cũ được giữ dạng re-export để các script/test hiện có tiếp tục sử dụng; mã mới nên import trực tiếp từ `models/`.

Các giới hạn vận hành cũ vẫn tồn tại: chat lưu trong bộ nhớ tiến trình, SSE thăm dò mỗi 2 giây và không có replay bền vững; việc kiểm thử PGlite không thay thế kiểm thử PostgreSQL nhiều kết nối, máy in thật hoặc tải production.
