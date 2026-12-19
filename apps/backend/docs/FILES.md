> Học mã nguồn: [Giải thích ngắn từng file backend](DOC-TUNG-FILE.md).

> **Ghi chú đọc file:** Bản đồ các thư mục và file chính. Tìm nghiệp vụ → tìm đường dẫn tương ứng → mở mã nguồn và đọc ghi chú ở đầu file.

# Bản đồ mã nguồn backend

Tài liệu này mô tả cấu trúc hiện tại. Xem [ARCHITECTURE.md](ARCHITECTURE.md) để hiểu luồng MVC, quy tắc transaction và cách thêm chức năng.

| Đường dẫn | Vai trò |
| --- | --- |
| `src/server.ts` | Khởi động HTTP, mở ba database, chạy worker outbox và đóng kết nối khi dừng |
| `src/app.ts` | Ghép middleware, API router và xử lý lỗi |
| `src/routes/index.ts` | Ghép docs, UI contract và legacy theo đúng thứ tự |
| `src/routes/catalog.ts` | Danh mục endpoint legacy |
| `src/routes/legacy.ts` | Đăng ký route legacy với controller |
| `src/routes/ui-v1.ts` | Đăng ký route UI; nhận diện đường dẫn trùng legacy |
| `src/config/ui-catalog.json` | Danh mục endpoint của giao diện |
| `src/controllers/legacy.controller.ts` | Nhận HTTP legacy, xác thực/validation, gọi service, trả kết quả |
| `src/controllers/ui.controller.ts` | Nhận HTTP UI, cookie/CSRF, multipart, điều phối service và phản hồi |
| `src/controllers/media.controller.ts` | Trả ảnh món công khai với cache header |
| `src/controllers/events.controller.ts` | Vòng đời SSE: heartbeat, cập nhật trạng thái và đóng kết nối |
| `src/controllers/docs.controller.ts` | Trả tài liệu OpenAPI |
| `src/models/` | Thực thể nghiệp vụ, context, kiểu endpoint và giao diện database |
| `src/views/json.ts` | Định dạng JSON legacy/UI và metadata/ETag của UI |
| `src/middlewares/http.ts` | Helmet, CORS, request ID, proxy, JSON body và HTTP rate limit |
| `src/middlewares/auth.ts` | Chuyển thông tin HTTP cho service xác thực |
| `src/middlewares/session-cookie.ts` | Đọc và chọn tên cookie theo vai trò |
| `src/middlewares/multipart.ts` | Đọc metadata/file multipart, chuẩn bị ảnh chứng từ |
| `src/middlewares/cloudflare-ip.ts` | Xác minh proxy Cloudflare và IP khách |
| `src/middlewares/guest-rate-limit.ts` | Giới hạn thao tác ghi của thiết bị khách |
| `src/middlewares/error.ts` | Ánh xạ lỗi và che chi tiết nội bộ |
| `src/services/legacy.ts` | Chọn service nghiệp vụ theo catalog legacy |
| `src/services/authentication.ts` | Xác minh token, phiên, quyền và mạng nhân viên |
| `src/services/authorization.ts` | Kiểm tra quyền truy cập lượt của khách |
| `src/services/account-session.ts` | Nghiệp vụ phiên nhân viên/quản lý cho UI |
| `src/services/guest-session.ts` | Xác minh QR/Turnstile và tạo/khôi phục phiên khách |
| `src/services/context.ts` | Biên nhận idempotency, khóa lượt và điều kiện cho phép thay đổi |
| `src/services/management.ts`, `ui-management.ts` | Tài khoản, thực đơn, chính sách và adapter quản lý |
| `src/services/operations.ts`, `ui-operations.ts` | Bàn/lượt/vé, đặt món, duyệt/giao món và hỗ trợ |
| `src/services/finance.ts`, `ui-finance.ts` | Bill, thu/hoàn tiền, đối chiếu phiên bản và đóng lượt sau thanh toán |
| `src/services/printing.ts`, `ui-printing.ts` | Hàng đợi in, agent, lease và chuyển outbox |
| `src/services/menu-outbox.ts` | Đồng bộ trạng thái còn/hết món |
| `src/services/reports.ts` | Báo cáo theo ngày kinh doanh |
| `src/services/ui-paper.ts` | Xem trước và ghi nhận đối chiếu giấy |
| `src/services/media.ts`, `image.ts`, `storage.ts` | Ảnh món, xử lý ảnh và lưu chứng từ |
| `src/services/system.ts` | Kiểm tra database sẵn sàng và lấy chứng từ |
| `src/services/visit-chat.ts` | Chat trong lượt, giới hạn gửi và xóa khi kết thúc |
| `src/services/customer.ts` | Quy tắc thông tin khách, QR và Turnstile |
| `src/services/ui-common.ts` | Phân trang, CSRF, ETag, phiên bản bill và tra kết quả lệnh |
| `src/repositories/*.repository.ts` | SQL theo từng nghiệp vụ; nhận connection từ service |
| `src/repositories/database.ts` | Pool PostgreSQL, transaction và helper đọc một dòng |
| `src/repositories/row-names.ts` | Chuẩn hóa tên bảng/cột tiếng Việt về trường dữ liệu của ứng dụng |
| `src/validators/` | Schema Zod cho API legacy và UI |
| `src/utils/` | Tiền, mã hóa, CIDR, serialize, VietQR và sinh OpenAPI |
| `migrations/{management,operations,finance}/` | Migration độc lập cho ba database |
| `scripts/` | Migration, bootstrap, kiểm tra kết nối, smoke test và sinh tài liệu |
| `tests/architecture.test.ts` | Kiểm tra ranh giới MVC và nơi đặt SQL |
| `tests/api.test.ts`, `ui.test.ts` | Kiểm thử luồng API, quyền, nghiệp vụ và transaction với PGlite |
| `tests/domain.test.ts`, `schema.test.ts`, `cloudflare-ip.test.ts` | Kiểm thử nghiệp vụ độc lập, schema/migration và IP proxy |

Giao diện người dùng nằm tại `apps/frontend`. Thư mục `storage` chứa dữ liệu ảnh/chứng từ khi chạy, không phải mã nguồn hoặc thư mục public.