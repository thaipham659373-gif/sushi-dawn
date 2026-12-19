# Đọc từng file backend

Mỗi tệp TypeScript trong `src/` có ghi chú ở đầu tệp (dạng `LỚP · vai trò`); bảng dưới đây được tổng hợp từ các ghi chú đó. Script, test, Dockerfile có ghi chú `GHI CHÚ ĐỌC MÃ` riêng. Đường dẫn tính từ `apps/backend`. Kiến trúc chung: [ARCHITECTURE.md](ARCHITECTURE.md).

## Thứ tự nên đọc

1. `src/server.ts` → `src/app.ts` → `src/middlewares/http.ts`: hệ thống khởi động thế nào.
2. `src/routes/index.ts` → `src/routes/ui.routes.ts` (bảng `HANDLERS`) → `src/middlewares/ui-request.ts`: một yêu cầu được kiểm tra và chuyển tới controller nào.
3. `src/controllers/ui.controller.ts` → `src/controllers/staff/bill.controller.ts`: controller nhận ngữ cảnh, gọi Model, chọn View.
4. `src/models/shared/context.ts` → `src/models/invoice.model.ts` → `src/models/db.ts`: dữ liệu, nghiệp vụ, khóa, chống ghi trùng và truy vấn.
5. `src/views/json.view.ts` → `src/middlewares/error.ts` → `src/views/error.view.ts`: kết quả và lỗi trả về giao diện.
6. `tests/ui.test.ts`: ví dụ gọi API theo luồng thực tế; `tests/architecture.test.ts`: luật MVC được kiểm tra tự động.

## Từ ngữ dùng trong ghi chú

| Từ | Ý nghĩa |
| --- | --- |
| actor | Tài khoản, thiết bị khách hoặc agent đang thực hiện thao tác |
| context / x | Gói dữ liệu middleware chuẩn bị rồi truyền vào Controller và Model: database, actor, body, params, query và key |
| transaction | Nhóm lệnh dùng chung kết nối, commit khi thành công hoặc rollback khi lỗi |
| receipt / idempotency | Lưu kết quả theo mã yêu cầu để retry không ghi trùng |
| ETag / revision | Phiên bản dữ liệu dùng để ngăn ghi đè bản đã thay đổi |
| outbox | Hàng đợi ghi cùng giao dịch, được worker chuyển sang nơi nhận sau đó |
| SSE | Kết nối HTTP giữ mở để server gửi cập nhật trạng thái |
| schema Zod | Quy tắc kiểm tra dữ liệu đầu vào trong mã |
| schema database | Cấu trúc bảng/cột/ràng buộc trong PostgreSQL |

## Khởi động và cấu hình

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/server.ts](../src/server.ts) | Điểm chạy backend | Luồng: kiểm tra cấu hình -> mở 3 CSDL -> tạo ứng dụng Express (app.ts) và nghe HTTP |
| [src/app.ts](../src/app.ts) | Dựng ứng dụng Express theo mô hình MVC | middlewares/ bảo vệ HTTP, xác thực, CSRF, giới hạn tốc độ, nhận tệp, bắt lỗi routes/ đường dẫn API -> controller controllers/ nhận yêu cầu, gọi model, chọn view để trả kết quả models/ truy vấn CSDL + quy tắc nghiệp vụ (bàn, lượt, đơn, bill...) views/ trình bày phản hồi: JSON, luồng sự kiện, tệp, lỗi Luồng: configureHttp -> /api/v1 (routes) -> 404 -> errorHandler. server.ts và bộ test dùng chung hàm createApp này. |
| [src/config/env.ts](../src/config/env.ts) | Đọc và kiểm tra cấu hình chạy từ biến môi trường (.env) | Luồng: nạp cấu hình -> chuyển giá trị sang kiểu cần dùng -> xuất env -> validateRuntimeConfig kiểm tra điều kiện khi khởi động. Lưu ý: không ghi mật khẩu thật vào file này; cấu hình bí mật nằm ngoài mã nguồn. |
| [src/config/legacy-catalog.ts](../src/config/legacy-catalog.ts) | Danh mục endpoint của API cũ (Bearer token) | Mỗi dòng add(...) khai báo: phương thức, đường dẫn, quyền, nhóm nghiệp vụ, tên thao tác, schema, mô tả. routes/legacy.routes.ts đọc danh mục để đăng ký đường dẫn; controllers/legacy.controller.ts tìm hàm Model theo (nhóm, thao tác) trong models/shared/run.ts; utils/openapi.ts sinh tài liệu. Đây là dữ liệu, giống config/ui-catalog.json của API giao diện. |
| [Dockerfile](../Dockerfile) | Đóng gói backend thành container qua hai giai đoạn. | Giai đoạn build cài thư viện và biên dịch → giai đoạn chạy lấy dist/dependency production → dùng user node và mở cổng 4000. |
| [package.json](../package.json) | Khai báo thư viện và lệnh chạy backend. | npm đọc scripts/dependencies → chọn dev/build/test/migrate → chạy lệnh tương ứng. JSON chuẩn không hỗ trợ comment; giải thích được đặt trong tài liệu tra cứu. |
| [tsconfig.json](../tsconfig.json) | Cấu hình trình biên dịch TypeScript. | tsc đọc cấu hình → kiểm tra src theo strict/NodeNext → xuất JavaScript ES2022 vào dist. JSON chuẩn không hỗ trợ comment; giải thích được đặt trong tài liệu tra cứu. |
| [.prettierrc.json](../.prettierrc.json) | Quy ước định dạng mã nguồn. | Prettier đọc singleQuote/printWidth/trailingComma → định dạng file khi được gọi. JSON chuẩn không hỗ trợ comment; giải thích được đặt trong tài liệu tra cứu. |
| [src/config/ui-catalog.json](../src/config/ui-catalog.json) | Danh mục endpoint UI mà router sử dụng. | Router đọc endpoints để đăng ký URL/quyền/status; bộ sinh OpenAPI đọc cùng dữ liệu. JSON chuẩn không hỗ trợ comment; giải thích được đặt trong tài liệu tra cứu. |
| [README.md](../README.md) | Hướng dẫn chung và các ghi chú lịch sử của backend. | Đọc hướng dẫn kiến trúc mới → cấu hình môi trường → chọn lệnh chạy/kiểm tra phù hợp; các đoạn lịch sử có thể mô tả phiên bản cũ. |

## routes — đường dẫn → controller

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/routes/index.ts](../src/routes/index.ts) | Ghép mọi đường dẫn dưới /api/v1 | /openapi.json, /ui-openapi.json tài liệu API (docs.controller) ui.routes.ts API giao diện mới (cookie + CSRF), mỗi mã API một controller legacy.routes.ts API cũ (Bearer token) Thứ tự phải giữ: API giao diện trước, API cũ sau (một số đường dẫn trùng nhau, cookie hoặc header X-API-Contract: ui-v1 quyết định bên nào xử lý). |
| [src/routes/legacy.routes.ts](../src/routes/legacy.routes.ts) | API cũ (Bearer token): đường dẫn trong config/legacy-catalog.ts -> legacy.controller | Một yêu cầu đi qua: legacy-request (middleware) -> LegacyController -> Model -> View |
| [src/routes/ui.routes.ts](../src/routes/ui.routes.ts) | API giao diện (ui-v1): đường dẫn -> Controller | Danh sách đường dẫn, phương thức, quyền và mã trả về nằm trong config/ui-catalog.json (mỗi API có một mã: KH = khách, NV = nhân viên, QL = quản lý...). Bảng HANDLERS dưới đây cho biết mã nào do Controller nào xử lý. Một yêu cầu đi qua: ui-request (middleware) -> Controller -> Model -> View (renderUi) (controllers/ui.controller.ts: respond chạy hàm controller rồi chọn View JSON) |

## middlewares — kiểm tra trước controller

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/middlewares/auth.ts](../src/middlewares/auth.ts) | Xác thực người gọi API | Đọc token (cookie HttpOnly hoặc Bearer), hỏi Model xem token thuộc ai: máy khách (device) · chương trình in (agent) · tài khoản nhân viên / quản lý (account). Nhân viên chỉ được làm việc trong mạng của quán (STAFF_NETWORKS). |
| [src/middlewares/cloudflare-ip.ts](../src/middlewares/cloudflare-ip.ts) | Lấy IP thật của khách khi đứng sau proxy Cloudflare tin cậy | Luồng: IP kết nối có thuộc dải Cloudflare đã khai báo? -> đọc header CF-Connecting-IP |
| [src/middlewares/error.ts](../src/middlewares/error.ts) | Bắt lỗi cho toàn bộ ứng dụng | Đổi mọi loại lỗi (kiểm tra dữ liệu, nghiệp vụ, CSDL, tải tệp) thành mã + câu tiếng Việt, rồi giao cho View lỗi (views/error.view.ts) trình bày. Lỗi nội bộ không lộ chi tiết ra ngoài. |
| [src/middlewares/guest-rate-limit.ts](../src/middlewares/guest-rate-limit.ts) | Giới hạn tốc độ ghi của máy khách | Luồng: nhận request và người gọi (máy khách) -> tính bộ đếm theo máy / lượt -> quá hạn mức thì báo "gửi quá nhanh" (429), chưa quá thì cho đi tiếp. |
| [src/middlewares/http.ts](../src/middlewares/http.ts) | Lớp bảo vệ HTTP chung cho mọi yêu cầu (chạy trước routes) | Theo thứ tự: 1. Ẩn X-Powered-By, chọn cách lấy IP thật (proxy thường hoặc Cloudflare) 2. helmet (header bảo mật) + CORS chỉ cho các Origin trong cấu hình 3. Gắn X-Request-Id cho từng yêu cầu, cấm lưu đệm (Cache-Control: no-store) 4. Giới hạn tốc độ: 300 yêu cầu/phút/IP; ảnh món riêng; đăng nhập 20 lần/15 phút 5. Đọc JSON (tối đa 8 MB); giới hạn số lần quét QR sai của một bàn Không có nghiệp vụ gọi món / thanh toán ở đây. |
| [src/middlewares/legacy-request.ts](../src/middlewares/legacy-request.ts) | Chuẩn bị một yêu cầu của API cũ (Bearer token) trước khi tới Controller | Theo thứ tự: 1. Xác thực Bearer token đúng quyền của endpoint (middlewares/auth.ts -> Model) 2. Giới hạn tốc độ ghi của máy khách 3. Kiểm tra tham số đường dẫn (UUID), body theo schema, tham số trang (limit/offset) 4. Lệnh ghi phải có Idempotency-Key (trừ login / logout / dispatch) 5. Gói tất cả thành "ngữ cảnh" (Context) đặt ở res.locals.ctx cho Controller dùng |
| [src/middlewares/ui-request.ts](../src/middlewares/ui-request.ts) | Chuẩn bị một yêu cầu của API giao diện (ui-v1) trước khi tới Controller | Theo thứ tự: 1. Lấy token phiên từ cookie đúng vai trò (sd_guest / sd_staff / sd_manager) 2. Xác thực người gọi (middlewares/auth.ts -> Model) 3. Chặn giả mạo: Origin phải đúng; lệnh ghi bằng cookie phải kèm X-CSRF-Token đúng 4. Giới hạn tốc độ ghi của máy khách 5. Kiểm tra tham số đường dẫn (UUID), Idempotency-Key, đọc multipart nếu có 6. Gói tất cả thành "ngữ cảnh" (UIContext) đặt ở res.locals.ctx cho Controller dùng |
| [src/middlewares/upload.ts](../src/middlewares/upload.ts) | Nhận dữ liệu multipart (ảnh món, ảnh chứng từ chuyển khoản) |  |

## controllers — CONTROLLER

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/controllers/auth.controller.ts](../src/controllers/auth.controller.ts) | Đăng nhập / phiên / đăng xuất của nhân viên (XT01, XT03, XT05) và quản lý (XT02, XT04, XT06) | Đăng nhập thành công: Model tạo phiên, Controller đặt token vào cookie HttpOnly (JS không đọc được) và trả về csrfToken để giao diện gửi kèm các lệnh ghi. |
| [src/controllers/chat.controller.ts](../src/controllers/chat.controller.ts) | Chat giữa bàn và quầy (KH14, KH15 phía khách; NV47, NV48 phía nhân viên) |  |
| [src/controllers/docs.controller.ts](../src/controllers/docs.controller.ts) | Tài liệu API dạng OpenAPI (JSON) cho lập trình viên / công cụ thử API | GET /api/v1/openapi.json API cũ (sinh từ config/legacy-catalog.ts + validators) GET /api/v1/ui-openapi.json API giao diện (sinh từ config/ui-catalog.json) |
| [src/controllers/event.controller.ts](../src/controllers/event.controller.ts) | Luồng sự kiện thời gian thực (HT01 khách, HT02 nhân viên) và kết quả lệnh (HT03–HT05) | Cứ 2 giây hỏi Model trạng thái mới (giống KH02 / NV01); có thay đổi mới gửi cho trình duyệt. Phiên hết hiệu lực (lượt đóng, máy bị thu hồi, đăng xuất) -> gửi session-ended rồi đóng luồng. |
| [src/controllers/guest.controller.ts](../src/controllers/guest.controller.ts) | Web khách: vào bàn bằng QR, thực đơn, gọi món, đơn, hóa đơn, gọi nhân viên. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/legacy.controller.ts](../src/controllers/legacy.controller.ts) | API cũ (Bearer token, tài liệu docs/API.md) | Mỗi dòng trong config/legacy-catalog.ts ghi (nhóm, thao tác). Controller tìm hàm Model theo tên thao tác trong bảng models/shared/run.ts rồi chạy. Giữ lại để các script và tài liệu cũ vẫn dùng được. |
| [src/controllers/print-agent.controller.ts](../src/controllers/print-agent.controller.ts) | Chương trình in đặt ở quầy (máy in nhiệt) gọi các API này. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/public.controller.ts](../src/controllers/public.controller.ts) | Trang công khai (chưa đăng nhập): thông tin quán, kiểm tra QR bàn, ảnh món. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/ui.controller.ts](../src/controllers/ui.controller.ts) | Khung chung cho API giao diện (ui-v1) | routes/ui.routes.ts chọn hàm controller theo mã API (KH01, NV32, QL18...). Hàm respond ở đây chạy hàm đó với "ngữ cảnh" middlewares/ui-request.ts đã chuẩn bị, rồi đưa kết quả cho View JSON (views/json.view.ts). Hàm nào tự trả kết quả (cookie, ảnh, luồng sự kiện) thì View bỏ qua. |
| [src/controllers/manager/bank.controller.ts](../src/controllers/manager/bank.controller.ts) | App quản lý · Tài khoản nhận chuyển khoản. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/manager/employee.controller.ts](../src/controllers/manager/employee.controller.ts) | App quản lý · Tài khoản nhân viên. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/manager/invoice.controller.ts](../src/controllers/manager/invoice.controller.ts) | App quản lý · Tra cứu bill, chi tiết lượt, ảnh chứng từ (chỉ xem). | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/manager/menu.controller.ts](../src/controllers/manager/menu.controller.ts) | App quản lý · Thực đơn: nhóm món, món, ảnh món. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/manager/policy.controller.ts](../src/controllers/manager/policy.controller.ts) | App quản lý · Gói & chính sách giá. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/manager/report.controller.ts](../src/controllers/manager/report.controller.ts) | App quản lý · Báo cáo doanh thu, tiền vào/ra, khách, thời gian phục vụ. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/manager/table.controller.ts](../src/controllers/manager/table.controller.ts) | App quản lý · Bàn & mã QR. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/staff/bill.controller.ts](../src/controllers/staff/bill.controller.ts) | Web nhân viên · Bill & thu tiền: chốt bill, thu tiền, hoàn tiền, in phiếu. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/staff/order.controller.ts](../src/controllers/staff/order.controller.ts) | Web nhân viên · Đơn gọi món: duyệt, giao món, loại phần, còn / hết món. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/staff/print.controller.ts](../src/controllers/staff/print.controller.ts) | Web nhân viên · In phiếu và đối chiếu phiếu giấy. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/staff/request.controller.ts](../src/controllers/staff/request.controller.ts) | Web nhân viên · Yêu cầu từ bàn: gọi nhân viên, yêu cầu thanh toán. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |
| [src/controllers/staff/table.controller.ts](../src/controllers/staff/table.controller.ts) | Web nhân viên · Bàn & lượt: danh sách bàn, mở lượt, khách, thời gian, máy khách. | Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày. |

## models — MODEL

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/models/account.model.ts](../src/models/account.model.ts) | Tài khoản nhân viên / quản lý: đăng nhập, phiên, mật khẩu. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/bank-account.model.ts](../src/models/bank-account.model.ts) | Tài khoản nhận chuyển khoản (VietQR). | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/chat.model.ts](../src/models/chat.model.ts) | Chat giữa bàn và quầy. Lưu tạm trong bộ nhớ máy chủ theo lượt; thu đủ tiền là xóa. |  |
| [src/models/customer.model.ts](../src/models/customer.model.ts) | Thông tin khách (tên + SĐT bắt buộc) và xác minh Cloudflare Turnstile chống bot. |  |
| [src/models/db.ts](../src/models/db.ts) | Kết nối 3 CSDL PostgreSQL (management / operations / finance) và transaction | Luồng: tạo pool riêng cho mỗi CSDL -> query (đổi tên cột tiếng Việt sang tên trong code, xem row-names.ts) -> transaction chạy BEGIN / COMMIT hoặc ROLLBACK trên cùng một kết nối -> close. Chỉ lớp Model dùng file này; Controller / View không truy vấn CSDL. |
| [src/models/device.model.ts](../src/models/device.model.ts) | Máy khách (điện thoại quét QR): phiên, tên / SĐT, thu hồi. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/file-storage.model.ts](../src/models/file-storage.model.ts) | Lưu / đọc tệp riêng tư trên ổ đĩa máy chủ (ảnh chứng từ chuyển khoản, ảnh món). |  |
| [src/models/invoice.model.ts](../src/models/invoice.model.ts) | Bill: tạm tính, chốt, hủy chốt, phiếu giấy. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. Khóa: mọi thao tác ảnh hưởng gọi món / bill đều khóa dòng lượt ở CSDL operations trước. All mutations affecting ordering/billing acquire the operations visit row first. Finance commits while that lock is held; this is NOT a distributed transaction. |
| [src/models/menu.model.ts](../src/models/menu.model.ts) | Thực đơn: nhóm món, món, ảnh món, còn / hết món. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/order.model.ts](../src/models/order.model.ts) | Đơn gọi món: tạo, sửa, hủy, duyệt, giao, loại phần. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/paper.model.ts](../src/models/paper.model.ts) | Đối chiếu phiếu giấy (khi mất mạng phải ghi tay). | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/payment.model.ts](../src/models/payment.model.ts) | Khoản thu: ghi nhận, xác nhận đủ, sửa, hoàn tiền. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. Khóa: mọi thao tác ảnh hưởng gọi món / bill đều khóa dòng lượt ở CSDL operations trước. All mutations affecting ordering/billing acquire the operations visit row first. Finance commits while that lock is held; this is NOT a distributed transaction. |
| [src/models/policy.model.ts](../src/models/policy.model.ts) | Gói & chính sách giá: phiên bản, bản nháp, công bố. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/print.model.ts](../src/models/print.model.ts) | In phiếu: máy in, hàng đợi in, chương trình in. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/receipt.model.ts](../src/models/receipt.model.ts) | Biên nhận lệnh (Idempotency): đọc lại kết quả một lệnh đã gửi khi mất mạng giữa chừng. |  |
| [src/models/report.model.ts](../src/models/report.model.ts) | Báo cáo: doanh thu, tiền vào/ra, khách, thời gian. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/request.model.ts](../src/models/request.model.ts) | Yêu cầu từ bàn: gọi nhân viên, yêu cầu thanh toán. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/row-names.ts](../src/models/row-names.ts) | Bảng đổi tên bảng / cột tiếng Việt trong CSDL sang tên dùng trong code | Ví dụ cột ma_id -> id. models/db.ts dùng bảng này để mọi hàm Model đọc dữ liệu bằng tên ổn định, không phụ thuộc tên vật lý tiếng Việt không dấu trong PostgreSQL. |
| [src/models/table.model.ts](../src/models/table.model.ts) | Bàn ăn: danh sách, trạng thái, mã QR cố định. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/ticket.model.ts](../src/models/ticket.model.ts) | Vé khách trong lượt: thêm khách, khách rời, sửa ghi nhầm. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/visit.model.ts](../src/models/visit.model.ts) | Lượt buffet: mở, xem, nâng gói / gia hạn, đóng. | Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View. |
| [src/models/shared/context.ts](../src/models/shared/context.ts) | Phần dùng chung cho mọi model | dữ liệu gửi lên (body), tham số đường dẫn (params), truy vấn (query), khóa chống ghi trùng. lượt trước để hai người bấm cùng lúc không làm sai số liệu. |
| [src/models/shared/run.ts](../src/models/shared/run.ts) | Bảng thao tác nghiệp vụ theo tên | API cũ (Bearer token, config/legacy-catalog.ts) gọi nghiệp vụ theo tên thao tác, ví dụ 'openVisit'. Bảng dưới đây nối tên đó với hàm Model tương ứng. API giao diện mới cũng dùng lại các hàm này qua runOperation / runManagement / runFinance (kèm kiểm tra dữ liệu như bản cũ). |

## views — VIEW

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/views/error.view.ts](../src/views/error.view.ts) | Trả lỗi | API giao diện: dạng application/problem+json (có code để frontend tự dịch câu tiếng Việt). API cũ: { error: { code, message, details }, requestId }. |
| [src/views/file.view.ts](../src/views/file.view.ts) | Trả tệp (ảnh món, ảnh chứng từ) |  |
| [src/views/json.view.ts](../src/views/json.view.ts) | Trả dữ liệu dạng JSON | Controller chỉ đưa "dữ liệu thô" (dòng CSDL, tên cột snake_case). View lo việc trình bày: - đổi tên trường sang camelCase cho giao diện, - bọc theo đúng khuôn trả về của API, - gắn header ETag khi dữ liệu có phiên bản (để sửa có If-Match). |
| [src/views/sse.view.ts](../src/views/sse.view.ts) | Luồng sự kiện (Server-Sent Events) | Trình duyệt mở EventSource và nhận các sự kiện: state : trạng thái mới (giống KH02 / NV01), chỉ gửi khi có thay đổi session-ended : phiên đã kết thúc (lượt đóng / máy bị thu hồi / đăng xuất) ": ping" : giữ kết nối, không làm gì |

## validators

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/validators/schemas.ts](../src/validators/schemas.ts) | Schema Zod cho dữ liệu gửi lên API cũ | Khai báo kiểu và giới hạn từng trường -> middlewares/legacy-request.ts chọn schema theo endpoint |
| [src/validators/ui.ts](../src/validators/ui.ts) | Quy tắc dùng chung cho API giao diện (ui-v1) | UUID, số tiền, chuỗi, tham số trang... Model và middleware dùng các schema này để parse dữ liệu; sai thì trả lỗi 400 có danh sách trường sai. |

## utils

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/utils/case.ts](../src/utils/case.ts) | Đổi tên trường snake_case (CSDL) sang camelCase (JSON cho giao diện) | Áp dụng đệ quy cho object / mảng; ngày giờ đổi sang chuỗi ISO. View JSON và SSE dùng hàm này. |
| [src/utils/cookie.ts](../src/utils/cookie.ts) | Cookie phiên đăng nhập | Mỗi vai trò có cookie HttpOnly riêng: sd_guest (máy khách), sd_staff (nhân viên), sd_manager (quản lý). Middleware đọc cookie để xác thực; Controller đặt / xóa cookie khi đăng nhập, đăng xuất, kích hoạt máy khách. |
| [src/utils/errors.ts](../src/utils/errors.ts) | Lỗi nghiệp vụ và hàm kiểm tra điều kiện | check(điều kiện, câu báo lỗi, status, code): sai thì ném ApiError; middlewares/error.ts chuyển lỗi thành câu trả lời HTTP qua views/error.view.ts. |
| [src/utils/etag.ts](../src/utils/etag.ts) | ETag: dấu vân tay nội dung một dòng dữ liệu | Giao diện gửi lại qua header If-Match khi sửa; Model so sánh để không ghi đè bản người khác vừa đổi. |
| [src/utils/image.ts](../src/utils/image.ts) | Chuyển ảnh tải lên (JPG / PNG / WebP...) sang WebP | Ảnh món thu về tối đa 400x400 cho nhẹ; bỏ metadata của ảnh gốc. |
| [src/utils/money.ts](../src/utils/money.ts) | Tính tiền bằng BigInt và ngày kinh doanh (09:00 -> 09:00) | Luồng: đọc tiền dạng chuỗi -> tính phần thu / tiền thừa hoặc tổng vé / phí / ưu đãi |
| [src/utils/network.ts](../src/utils/network.ts) | Kiểm tra IP có thuộc mạng của quán (STAFF_NETWORKS) không | Nhân viên chỉ được làm việc trong mạng quán; middleware xác thực và Model đăng nhập dùng hàm này. |
| [src/utils/openapi.ts](../src/utils/openapi.ts) | Sinh tài liệu OpenAPI cho API cũ | Luồng: đọc config/legacy-catalog.ts và schema Zod -> đổi schema thành JSON Schema |
| [src/utils/security.ts](../src/utils/security.ts) | Token, băm mật khẩu, hash và mã hóa biên nhận | Sinh token ngẫu nhiên; băm / so mật khẩu bằng scrypt; chuẩn hóa + hash nội dung; mã hóa / giải mã biên nhận chống ghi trùng bằng AES-256-GCM. |
| [src/utils/signing.ts](../src/utils/signing.ts) | Ký HMAC bằng khóa bí mật của máy chủ | Dùng cho mã CSRF (gắn với token phiên) và con trỏ phân trang (không cho sửa tay). |
| [src/utils/ui-openapi.ts](../src/utils/ui-openapi.ts) | Sinh tài liệu OpenAPI cho API giao diện (ui-v1) | Luồng: đọc config/ui-catalog.json và quy ước dữ liệu -> dựng mô tả endpoint / schema / bảo mật |
| [src/utils/vietqr.ts](../src/utils/vietqr.ts) | Tạo link ảnh VietQR theo tài khoản nhận tiền và số tiền còn thiếu | Luồng: kiểm tra mã BIN / số tài khoản / số tiền -> tạo link kèm nội dung chuyển khoản Lưu ý: tạo QR không có nghĩa là tiền đã vào tài khoản; nhân viên vẫn phải xác nhận. |

## scripts

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [scripts/adopt-legacy.ts](../scripts/adopt-legacy.ts) | Ghi nhận database cũ cài thủ công vào lịch sử migration. | Đọc SQL 001 → đối chiếu schema cũ và ledger → ghi checksum 001 nếu phù hợp → đóng kết nối. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |
| [scripts/apply-shared-orders.ts](../scripts/apply-shared-orders.ts) | Áp dụng riêng migration sửa đơn chờ của khách. | Đọc operations/008 → tính checksum → khóa migration → bỏ qua nếu đã đúng hoặc chạy SQL và ghi ledger → đóng kết nối. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |
| [scripts/bootstrap.ts](../scripts/bootstrap.ts) | Tạo tài khoản quản lý đầu tiên. | Đọc username/password từ môi trường → khóa quản trị tài khoản → yêu cầu bảng tài khoản rỗng → băm mật khẩu và tạo manager. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |
| [scripts/check-connection.ts](../scripts/check-connection.ts) | Kiểm tra kết nối ba database, không tạo dữ liệu mẫu. | Mở kết nối → đọc tên database/tài khoản và sự tồn tại bảng → in kết quả đã che thông tin nhạy cảm → đóng kết nối. |
| [scripts/check-workflow.ts](../scripts/check-workflow.ts) | Thống kê điều kiện dữ liệu để vận hành. | Đếm tài khoản/menu/chính sách/bàn/máy in và kiểm tra migration → ghi báo cáo JSON → đóng kết nối. |
| [scripts/configure-vietqr.ts](../scripts/configure-vietqr.ts) | Thiết lập tài khoản nhận chuyển khoản Vietcombank. | Đọc số tài khoản/chủ tài khoản từ môi trường → kiểm tra → thêm hoặc cập nhật tài khoản nhận tiền trong transaction → đóng kết nối. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |
| [scripts/docs.ts](../scripts/docs.ts) | Sinh tài liệu API legacy từ mã khai báo. | Đọc catalog/schema → tạo mô tả trường và endpoint → ghi API.md và OpenAPI vào docs. |
| [scripts/initialize-documented-config.ts](../scripts/initialize-documented-config.ts) | Khởi tạo cấu hình mẫu theo tài liệu dự án. | Kiểm tra chính sách hiện có và tài khoản admin → tạo chính sách/8 mức giá khi cần → bổ sung bàn B01–B05 và máy in giả lập. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |
| [scripts/inspect-schema.ts](../scripts/inspect-schema.ts) | Xem bảng và lịch sử migration của database hiện tại. | Kết nối từng database → đọc information_schema và api_migrations → in danh sách bảng/checksum → đóng kết nối. |
| [scripts/live-smoke.ts](../scripts/live-smoke.ts) | Kiểm tra nhẹ API bằng database đã cấu hình. | Tạo Express trên cổng tạm → kiểm tra kết nối và gọi các GET được liệt kê → lưu kết quả → đóng server/database. |
| [scripts/migrate.ts](../scripts/migrate.ts) | Áp dụng các thay đổi schema theo lịch sử. | Đọc SQL theo thứ tự ở từng database → tính checksum và khóa migration → bỏ qua file đã đúng hoặc chạy transaction → ghi ledger → đóng kết nối. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |
| [scripts/seed-dev.ts](../scripts/seed-dev.ts) | Tạo dữ liệu phục vụ chạy thử, chỉ dùng môi trường phát triển. | Chặn production → chuẩn bị tài khoản/cấu hình → gọi API tạo dữ liệu demo và lượt thử → in các link QR để mở giao diện. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |
| [scripts/ui-coverage.ts](../scripts/ui-coverage.ts) | Sinh tài liệu đối chiếu endpoint UI và legacy. | Đọc hai catalog → đối chiếu method/path và ánh xạ handler → ghi JSON, OpenAPI và Markdown. |
| [scripts/verify-browser.ts](../scripts/verify-browser.ts) | Kiểm thử luồng giao diện bằng Playwright. | Chọn PGlite hoặc database QA → chuẩn bị dữ liệu/server/frontend → điều khiển trình duyệt kiểm tra luồng → lưu kết quả và dọn tài nguyên. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |
| [scripts/verify-isolated.mjs](../scripts/verify-isolated.mjs) | Kiểm thử với ba database PostgreSQL QA tạm. | Tạo database QA và storage tạm → chạy các bước kiểm tra bằng tiến trình con → ghi báo cáo → xóa riêng tài nguyên QA trong finally. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |
| [scripts/vietnamese-schema.cjs](../scripts/vietnamese-schema.cjs) | Công cụ chuyển đổi schema/tên định danh dùng một lần. | Đọc tài liệu ánh xạ → phân tích SQL/mã nguồn → sinh các bản chuyển đổi và đối chiếu → ghi file kết quả. Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích. |

## tests

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [tests/api.test.ts](../tests/api.test.ts) | Kiểm thử nghiệp vụ qua API legacy. | Dựng ba database thử và Express → tạo dữ liệu thử → kiểm tra quyền/lượt/đơn/bill/in → giải phóng tài nguyên. |
| [tests/architecture.test.ts](../tests/architecture.test.ts) | Giữ đúng ranh giới MVC của backend. | Đọc mã src → phân tích AST → báo lỗi nếu SQL nằm ngoài models/, lớp import ngược chiều hoặc tên tệp sai quy ước (.model.ts / .controller.ts / .view.ts / .routes.ts). |
| [tests/cloudflare-ip.test.ts](../tests/cloudflare-ip.test.ts) | Kiểm thử xác định IP và rate limit qua Cloudflare. | Dựng ứng dụng thử → gửi header/IP giả lập → kiểm tra proxy tin cậy, chống giả mạo và tách giới hạn theo khách. |
| [tests/domain.test.ts](../tests/domain.test.ts) | Kiểm thử các quy tắc và hàm độc lập. | Chuẩn bị dữ liệu nhỏ → gọi hàm tính tiền/ngày/mã hóa/cấu hình → so kết quả bằng assert. |
| [tests/helpers.ts](../tests/helpers.ts) | Tiện ích dựng database và HTTP cho các bài test. | Tạo PGlite và chạy migration hoặc dùng PostgreSQL test → dựng HTTP/named pipe theo hệ điều hành → cung cấp mock Turnstile và hàm hỗ trợ. |
| [tests/schema.test.ts](../tests/schema.test.ts) | Kiểm thử SQL đóng gói, migration và việc đổi tên schema. | Dựng PGlite → chạy SQL/migration → đối chiếu bảng/cột/checksum và dữ liệu cũ → đóng database thử. |
| [tests/ui.test.ts](../tests/ui.test.ts) | Kiểm thử hợp đồng UI và luồng vận hành chính. | Dựng database/server thử → gọi API bằng cookie/CSRF → kiểm tra QR, ảnh, đơn, tiền, giấy, in, SSE và route → dọn tài nguyên. |

## migrations

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [migrations/management/001_source.sql](../migrations/management/001_source.sql) | Tạo schema gốc cho tài khoản, phiên, thực đơn và chính sách. | scripts/migrate.ts đọc file theo thứ tự trong management → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/management/002_api_receipts.sql](../migrations/management/002_api_receipts.sql) | Tạo bảng biên nhận chống ghi trùng trong management. | scripts/migrate.ts đọc file theo thứ tự trong management → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/management/005_vietnamese_identifiers.sql](../migrations/management/005_vietnamese_identifiers.sql) | Đổi tên bảng/cột sang tiếng Việt không dấu, giữ dữ liệu. | scripts/migrate.ts đọc file theo thứ tự trong management → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/management/006_availability_clock.sql](../migrations/management/006_availability_clock.sql) | Thêm mốc cập nhật còn/hết món riêng để tránh sự kiện cũ ghi đè. | scripts/migrate.ts đọc file theo thứ tự trong management → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/001_source.sql](../migrations/operations/001_source.sql) | Tạo schema gốc cho bàn, lượt, vé, đơn món, phục vụ và in. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/002_api_receipts.sql](../migrations/operations/002_api_receipts.sql) | Tạo bảng biên nhận chống ghi trùng trong operations. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/003_upgrade_deadline.sql](../migrations/operations/003_upgrade_deadline.sql) | Ràng buộc nâng gói 60 lên 90 phút phải cộng đúng 30 phút. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/005_vietnamese_identifiers.sql](../migrations/operations/005_vietnamese_identifiers.sql) | Đổi tên bảng/cột vận hành sang tiếng Việt không dấu. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/006_ui_workflows.sql](../migrations/operations/006_ui_workflows.sql) | Bổ sung các bảng hỗ trợ giao diện: gọi nhân viên và đối chiếu in/giấy. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/007_menu_outbox.sql](../migrations/operations/007_menu_outbox.sql) | Tạo hàng đợi đồng bộ trạng thái còn/hết món. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/008_guest_order_edits.sql](../migrations/operations/008_guest_order_edits.sql) | Lưu lịch sử trước/sau khi khách sửa đơn đang chờ. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/009_table_qr_sessions.sql](../migrations/operations/009_table_qr_sessions.sql) | Cho phép phiên thiết bị không cần lời mời, phục vụ QR bàn cố định. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/010_customer_information.sql](../migrations/operations/010_customer_information.sql) | Bổ sung cấu trúc thông tin khách cho phiên thiết bị. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/011_ten_sdt_khach.sql](../migrations/operations/011_ten_sdt_khach.sql) | Thêm/chuyển tên và số điện thoại khách sang trường riêng trên phiên thiết bị. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/operations/012_remove_duplicate_guest_information.sql](../migrations/operations/012_remove_duplicate_guest_information.sql) | Loại bỏ cấu trúc thông tin khách trùng sau khi chuyển sang các trường riêng. | scripts/migrate.ts đọc file theo thứ tự trong operations → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/finance/001_source.sql](../migrations/finance/001_source.sql) | Tạo schema gốc cho tài khoản nhận tiền, hóa đơn, thanh toán, hoàn tiền và chứng từ. | scripts/migrate.ts đọc file theo thứ tự trong finance → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/finance/002_api_receipts.sql](../migrations/finance/002_api_receipts.sql) | Tạo bảng biên nhận chống ghi trùng trong finance. | scripts/migrate.ts đọc file theo thứ tự trong finance → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/finance/003_print_outbox.sql](../migrations/finance/003_print_outbox.sql) | Tạo outbox lưu yêu cầu in cùng giao dịch tài chính. | scripts/migrate.ts đọc file theo thứ tự trong finance → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/finance/004_effective_payments.sql](../migrations/finance/004_effective_payments.sql) | Tạo view khoản thu hiệu lực, áp dụng lần hiệu chỉnh mới nhất. | scripts/migrate.ts đọc file theo thứ tự trong finance → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/finance/005_vietnamese_identifiers.sql](../migrations/finance/005_vietnamese_identifiers.sql) | Đổi tên bảng/cột tài chính sang tiếng Việt không dấu. | scripts/migrate.ts đọc file theo thứ tự trong finance → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/finance/006_thanh_toan_ket_hop.sql](../migrations/finance/006_thanh_toan_ket_hop.sql) | Đổi ràng buộc tài khoản/snapshot hóa đơn để hỗ trợ thanh toán kết hợp. | scripts/migrate.ts đọc file theo thứ tự trong finance → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |
| [migrations/finance/007_ma_bin_ngan_hang.sql](../migrations/finance/007_ma_bin_ngan_hang.sql) | Thêm BIN ngân hàng và bổ sung BIN Vietcombank vào dữ liệu phù hợp. | scripts/migrate.ts đọc file theo thứ tự trong finance → kiểm tra checksum → thực thi nếu chưa áp dụng → ghi lịch sử. Không thêm comment hoặc sửa SQL đã áp dụng: checksum tính trên toàn bộ nội dung file. |

## docs

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [docs/API.md](../docs/API.md) | Tài liệu API legacy được sinh từ catalog và schema. | Tra endpoint → xem quyền, đầu vào/đầu ra → mở hàm Model tương ứng; khi cần cập nhật tài liệu dùng scripts/docs.ts. |
| [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) | Hướng dẫn kiến trúc MVC mở rộng và nguyên tắc bảo trì. | Đọc trách nhiệm từng lớp → theo luồng request → nắm quy tắc transaction → áp dụng khi thêm chức năng. |
| [docs/FILES.md](../docs/FILES.md) | Bản đồ các thư mục và file chính. | Tìm nghiệp vụ → tìm đường dẫn tương ứng → mở mã nguồn và đọc ghi chú ở đầu file. |
| [docs/DATABASE-NAMES.md](../docs/DATABASE-NAMES.md) | Bảng đối chiếu tên định danh database. | Tra tên cũ/tên mới → đối chiếu SQL với trường được chuẩn hóa trong models/row-names.ts. |
| [docs/DATABASE-VI.md](../docs/DATABASE-VI.md) | Hướng dẫn chuyển schema sang tên tiếng Việt không dấu. | Đọc phạm vi đổi tên → đối chiếu migration và dữ liệu → sử dụng hướng dẫn phù hợp với trạng thái database. |
| [docs/VALIDATION.md](../docs/VALIDATION.md) | Ghi chép kiểm chứng và giới hạn tại các thời điểm trước. | Đọc thời điểm/phạm vi từng kết quả → phân biệt thử nghiệm PGlite với PostgreSQL/hardware thực tế. |
| [docs/database-names.json](../docs/database-names.json) | Dữ liệu ánh xạ tên bảng/cột phục vụ tài liệu và test schema. | Test đọc mapping → đối chiếu tên/cột trong database → xác nhận chuyển đổi schema. |
| [docs/openapi.json](../docs/openapi.json) | Đặc tả OpenAPI legacy dạng máy đọc. | Công cụ tài liệu/client đọc paths và schemas → hiển thị hoặc kiểm tra hợp đồng API; có thể sinh lại từ mã. |
| [docs/ui-openapi.json](../docs/ui-openapi.json) | Đặc tả OpenAPI UI dạng máy đọc. | Công cụ đọc endpoint/schema UI → hiển thị hợp đồng; có thể sinh lại bằng bộ sinh UI OpenAPI. |

## File tự sinh và dữ liệu vận hành

- `dist/`: JavaScript/JSON sinh từ `src/` khi build; mỗi file tương ứng với đường dẫn nguồn cùng tên. Đọc và sửa nguồn, không sửa bản build. Comment nguồn sẽ đi theo bản build nếu cấu hình biên dịch giữ comment.
- `node_modules/`: thư viện của bên thứ ba do npm quản lý. Không thêm ghi chú vào mã thư viện; xem vai trò dependency trong package.json.
- `storage/`: bytes ảnh món/chứng từ, không phải mã chương trình. Metadata và API quyết định ai được đọc; không mở công khai cả thư mục.
- `docs/DOC-TUNG-FILE.md`: tài liệu bạn đang đọc; tra theo đường dẫn để tìm luồng từng file.
- `migrations/*/README.md`: ghi chú cho từng SQL cùng thư mục, không được migration runner thực thi.

Các JSON và SQL được giữ nguyên nội dung. Không chạy script seed/migration/cấu hình/QA chỉ để xem ghi chú; các script đó có thể ghi database hoặc file. Mô tả trong tài liệu là giải thích mã hiện có, không xác nhận các script lịch sử đã được chạy thành công trên môi trường của bạn.
