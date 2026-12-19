> Học mã nguồn: [Giải thích ngắn từng file backend](DOC-TUNG-FILE.md).

> **Ghi chú đọc file:** Bản đồ các thư mục và file chính. Tìm nghiệp vụ → tìm đường dẫn tương ứng → mở mã nguồn và đọc ghi chú ở đầu file.

# Bản đồ mã nguồn backend (MVC)

Tài liệu này mô tả cấu trúc hiện tại. Xem [ARCHITECTURE.md](ARCHITECTURE.md) để hiểu luồng MVC, quy tắc transaction và cách thêm chức năng; bản đồ chung với frontend ở [KIEN-TRUC-MVC.md](../../../KIEN-TRUC-MVC.md).

| Đường dẫn | Vai trò |
| --- | --- |
| `src/server.ts` | Điểm chạy backend |
| `src/app.ts` | Dựng ứng dụng Express theo mô hình MVC |
| `src/config/env.ts` | Đọc và kiểm tra cấu hình chạy từ biến môi trường (.env) |
| `src/config/legacy-catalog.ts` | Danh mục endpoint của API cũ (Bearer token) |
| `src/routes/index.ts` | Ghép mọi đường dẫn dưới /api/v1 |
| `src/routes/legacy.routes.ts` | API cũ (Bearer token): đường dẫn trong config/legacy-catalog.ts -> legacy.controller |
| `src/routes/ui.routes.ts` | API giao diện (ui-v1): đường dẫn -> Controller |
| `src/middlewares/auth.ts` | Xác thực người gọi API |
| `src/middlewares/cloudflare-ip.ts` | Lấy IP thật của khách khi đứng sau proxy Cloudflare tin cậy |
| `src/middlewares/error.ts` | Bắt lỗi cho toàn bộ ứng dụng |
| `src/middlewares/guest-rate-limit.ts` | Giới hạn tốc độ ghi của máy khách |
| `src/middlewares/http.ts` | Lớp bảo vệ HTTP chung cho mọi yêu cầu (chạy trước routes) |
| `src/middlewares/legacy-request.ts` | Chuẩn bị một yêu cầu của API cũ (Bearer token) trước khi tới Controller |
| `src/middlewares/ui-request.ts` | Chuẩn bị một yêu cầu của API giao diện (ui-v1) trước khi tới Controller |
| `src/middlewares/upload.ts` | Nhận dữ liệu multipart (ảnh món, ảnh chứng từ chuyển khoản) |
| `src/controllers/auth.controller.ts` | Đăng nhập / phiên / đăng xuất của nhân viên (XT01, XT03, XT05) và quản lý (XT02, XT04, XT06) |
| `src/controllers/chat.controller.ts` | Chat giữa bàn và quầy (KH14, KH15 phía khách; NV47, NV48 phía nhân viên) |
| `src/controllers/docs.controller.ts` | Tài liệu API dạng OpenAPI (JSON) cho lập trình viên / công cụ thử API |
| `src/controllers/event.controller.ts` | Luồng sự kiện thời gian thực (HT01 khách, HT02 nhân viên) và kết quả lệnh (HT03–HT05) |
| `src/controllers/guest.controller.ts` | Web khách: vào bàn bằng QR, thực đơn, gọi món, đơn, hóa đơn, gọi nhân viên. |
| `src/controllers/legacy.controller.ts` | API cũ (Bearer token, tài liệu docs/API.md) |
| `src/controllers/print-agent.controller.ts` | Chương trình in đặt ở quầy (máy in nhiệt) gọi các API này. |
| `src/controllers/public.controller.ts` | Trang công khai (chưa đăng nhập): thông tin quán, kiểm tra QR bàn, ảnh món. |
| `src/controllers/ui.controller.ts` | Khung chung cho API giao diện (ui-v1) |
| `src/controllers/manager/bank.controller.ts` | App quản lý · Tài khoản nhận chuyển khoản. |
| `src/controllers/manager/employee.controller.ts` | App quản lý · Tài khoản nhân viên. |
| `src/controllers/manager/invoice.controller.ts` | App quản lý · Tra cứu bill, chi tiết lượt, ảnh chứng từ (chỉ xem). |
| `src/controllers/manager/menu.controller.ts` | App quản lý · Thực đơn: nhóm món, món, ảnh món. |
| `src/controllers/manager/policy.controller.ts` | App quản lý · Gói & chính sách giá. |
| `src/controllers/manager/report.controller.ts` | App quản lý · Báo cáo doanh thu, tiền vào/ra, khách, thời gian phục vụ. |
| `src/controllers/manager/table.controller.ts` | App quản lý · Bàn & mã QR. |
| `src/controllers/staff/bill.controller.ts` | Web nhân viên · Bill & thu tiền: chốt bill, thu tiền, hoàn tiền, in phiếu. |
| `src/controllers/staff/order.controller.ts` | Web nhân viên · Đơn gọi món: duyệt, giao món, loại phần, còn / hết món. |
| `src/controllers/staff/print.controller.ts` | Web nhân viên · In phiếu và đối chiếu phiếu giấy. |
| `src/controllers/staff/request.controller.ts` | Web nhân viên · Yêu cầu từ bàn: gọi nhân viên, yêu cầu thanh toán. |
| `src/controllers/staff/table.controller.ts` | Web nhân viên · Bàn & lượt: danh sách bàn, mở lượt, khách, thời gian, máy khách. |
| `src/models/account.model.ts` | Tài khoản nhân viên / quản lý: đăng nhập, phiên, mật khẩu. |
| `src/models/bank-account.model.ts` | Tài khoản nhận chuyển khoản (VietQR). |
| `src/models/chat.model.ts` | Chat giữa bàn và quầy. Lưu tạm trong bộ nhớ máy chủ theo lượt; thu đủ tiền là xóa. |
| `src/models/customer.model.ts` | Thông tin khách (tên + SĐT bắt buộc) và xác minh Cloudflare Turnstile chống bot. |
| `src/models/db.ts` | Kết nối 3 CSDL PostgreSQL (management / operations / finance) và transaction |
| `src/models/device.model.ts` | Máy khách (điện thoại quét QR): phiên, tên / SĐT, thu hồi. |
| `src/models/file-storage.model.ts` | Lưu / đọc tệp riêng tư trên ổ đĩa máy chủ (ảnh chứng từ chuyển khoản, ảnh món). |
| `src/models/invoice.model.ts` | Bill: tạm tính, chốt, hủy chốt, phiếu giấy. |
| `src/models/menu.model.ts` | Thực đơn: nhóm món, món, ảnh món, còn / hết món. |
| `src/models/order.model.ts` | Đơn gọi món: tạo, sửa, hủy, duyệt, giao, loại phần. |
| `src/models/paper.model.ts` | Đối chiếu phiếu giấy (khi mất mạng phải ghi tay). |
| `src/models/payment.model.ts` | Khoản thu: ghi nhận, xác nhận đủ, sửa, hoàn tiền. |
| `src/models/policy.model.ts` | Gói & chính sách giá: phiên bản, bản nháp, công bố. |
| `src/models/print.model.ts` | In phiếu: máy in, hàng đợi in, chương trình in. |
| `src/models/receipt.model.ts` | Biên nhận lệnh (Idempotency): đọc lại kết quả một lệnh đã gửi khi mất mạng giữa chừng. |
| `src/models/report.model.ts` | Báo cáo: doanh thu, tiền vào/ra, khách, thời gian. |
| `src/models/request.model.ts` | Yêu cầu từ bàn: gọi nhân viên, yêu cầu thanh toán. |
| `src/models/row-names.ts` | Bảng đổi tên bảng / cột tiếng Việt trong CSDL sang tên dùng trong code |
| `src/models/table.model.ts` | Bàn ăn: danh sách, trạng thái, mã QR cố định. |
| `src/models/ticket.model.ts` | Vé khách trong lượt: thêm khách, khách rời, sửa ghi nhầm. |
| `src/models/visit.model.ts` | Lượt buffet: mở, xem, nâng gói / gia hạn, đóng. |
| `src/models/shared/context.ts` | Phần dùng chung cho mọi model |
| `src/models/shared/run.ts` | Bảng thao tác nghiệp vụ theo tên |
| `src/views/error.view.ts` | Trả lỗi |
| `src/views/file.view.ts` | Trả tệp (ảnh món, ảnh chứng từ) |
| `src/views/json.view.ts` | Trả dữ liệu dạng JSON |
| `src/views/sse.view.ts` | Luồng sự kiện (Server-Sent Events) |
| `src/validators/schemas.ts` | Schema Zod cho dữ liệu gửi lên API cũ |
| `src/validators/ui.ts` | Quy tắc dùng chung cho API giao diện (ui-v1) |
| `src/utils/case.ts` | Đổi tên trường snake_case (CSDL) sang camelCase (JSON cho giao diện) |
| `src/utils/cookie.ts` | Cookie phiên đăng nhập |
| `src/utils/errors.ts` | Lỗi nghiệp vụ và hàm kiểm tra điều kiện |
| `src/utils/etag.ts` | ETag: dấu vân tay nội dung một dòng dữ liệu |
| `src/utils/image.ts` | Chuyển ảnh tải lên (JPG / PNG / WebP...) sang WebP |
| `src/utils/money.ts` | Tính tiền bằng BigInt và ngày kinh doanh (09:00 -> 09:00) |
| `src/utils/network.ts` | Kiểm tra IP có thuộc mạng của quán (STAFF_NETWORKS) không |
| `src/utils/openapi.ts` | Sinh tài liệu OpenAPI cho API cũ |
| `src/utils/security.ts` | Token, băm mật khẩu, hash và mã hóa biên nhận |
| `src/utils/signing.ts` | Ký HMAC bằng khóa bí mật của máy chủ |
| `src/utils/ui-openapi.ts` | Sinh tài liệu OpenAPI cho API giao diện (ui-v1) |
| `src/utils/vietqr.ts` | Tạo link ảnh VietQR theo tài khoản nhận tiền và số tiền còn thiếu |
| `migrations/{management,operations,finance}/` | Migration độc lập cho ba database |
| `scripts/` | Migration, bootstrap, kiểm tra kết nối, smoke test và sinh tài liệu |
| `tests/architecture.test.ts` | Kiểm tra luật MVC: SQL chỉ ở models/, chiều phụ thuộc giữa các lớp, quy ước tên tệp |
| `tests/api.test.ts`, `ui.test.ts` | Kiểm thử luồng API, quyền, nghiệp vụ và transaction với PGlite |
| `tests/domain.test.ts`, `schema.test.ts`, `cloudflare-ip.test.ts` | Kiểm thử nghiệp vụ độc lập, schema/migration và IP proxy |
