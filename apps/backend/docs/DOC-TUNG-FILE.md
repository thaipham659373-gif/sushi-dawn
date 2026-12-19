# Đọc từng file backend

Ghi chú ngắn đã được đặt ở đầu từng file TypeScript/JavaScript và Dockerfile. Tài liệu này giải thích cả JSON, SQL và tài liệu. Đường dẫn trong các bảng tính từ `apps/backend`.

## Thứ tự nên đọc

1. `src/server.ts` → `src/app.ts` → `src/middlewares/http.ts`: hệ thống khởi động thế nào.
2. `src/routes/index.ts` → `src/routes/ui-v1.ts` → `src/controllers/ui.controller.ts`: một request đi đâu.
3. `src/models/context.ts` → `src/services/ui-operations.ts` → `src/services/operations.ts`: dữ liệu và nghiệp vụ đặt món.
4. `src/services/context.ts` → `src/repositories/operations.repository.ts` → `src/repositories/database.ts`: khóa, chống ghi trùng và truy vấn.
5. `src/views/json.ts` → `src/middlewares/error.ts`: kết quả và lỗi trả về giao diện.
6. `tests/ui.test.ts`: xem các ví dụ gọi API theo luồng thực tế.

## Từ ngữ dùng trong ghi chú

| Từ | Ý nghĩa |
| --- | --- |
| actor | Tài khoản, thiết bị khách hoặc agent đang thực hiện thao tác |
| context / x | Gói dữ liệu truyền vào service: database, actor, body, params, query và key |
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
| [src/server.ts](../src/server.ts) | Điểm khởi động backend. | Kiểm tra môi trường → mở ba database → tạo Express và nghe HTTP → chạy outbox mỗi 3 giây → đóng kết nối khi dừng. |
| [src/app.ts](../src/app.ts) | Lắp ghép ứng dụng Express để server và bộ test dùng chung. | Nhận các kết nối database → cài middleware HTTP → gắn /api/v1 → xử lý 404 và lỗi → trả ứng dụng. |
| [src/config/env.ts](../src/config/env.ts) | Đọc và kiểm tra cấu hình chạy từ biến môi trường. | Nạp cấu hình → chuyển giá trị sang kiểu cần dùng → xuất env → validateRuntimeConfig kiểm tra điều kiện khi khởi động. Không ghi mật khẩu thật vào file này; cấu hình bí mật nằm ngoài mã nguồn. |
| [Dockerfile](../Dockerfile) | Đóng gói backend thành container qua hai giai đoạn. | Giai đoạn build cài thư viện và biên dịch → giai đoạn chạy lấy dist/dependency production → dùng user node và mở cổng 4000. |
| [package.json](../package.json) | Khai báo thư viện và lệnh chạy backend. | npm đọc scripts/dependencies → chọn dev/build/test/migrate → chạy lệnh tương ứng. JSON chuẩn không hỗ trợ comment; giải thích được đặt trong tài liệu tra cứu. |
| [tsconfig.json](../tsconfig.json) | Cấu hình trình biên dịch TypeScript. | tsc đọc cấu hình → kiểm tra src theo strict/NodeNext → xuất JavaScript ES2022 vào dist. JSON chuẩn không hỗ trợ comment; giải thích được đặt trong tài liệu tra cứu. |
| [.prettierrc.json](../.prettierrc.json) | Quy ước định dạng mã nguồn. | Prettier đọc singleQuote/printWidth/trailingComma → định dạng file khi được gọi. JSON chuẩn không hỗ trợ comment; giải thích được đặt trong tài liệu tra cứu. |
| [src/config/ui-catalog.json](../src/config/ui-catalog.json) | Danh mục endpoint UI mà router sử dụng. | Router đọc endpoints để đăng ký URL/quyền/status; bộ sinh OpenAPI đọc cùng dữ liệu. JSON chuẩn không hỗ trợ comment; giải thích được đặt trong tài liệu tra cứu. |
| [README.md](../README.md) | Hướng dẫn chung và các ghi chú lịch sử của backend. | Đọc hướng dẫn kiến trúc mới → cấu hình môi trường → chọn lệnh chạy/kiểm tra phù hợp; các đoạn lịch sử có thể mô tả phiên bản cũ. |

## models

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/models/account.ts](../src/models/account.ts) | Tài khoản và vai trò staff/manager sau khi chuẩn hóa tên trường database. | Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL. |
| [src/models/context.ts](../src/models/context.ts) | Actor là người/thiết bị thực hiện; Context gom database, body, params, query và key; UIContext bổ sung header. | Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL. |
| [src/models/database.ts](../src/models/database.ts) | Hợp đồng Connection, Database và bộ ba Databases; Row mô tả dòng dữ liệu linh hoạt. | Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL. |
| [src/models/endpoint.ts](../src/models/endpoint.ts) | Hình dạng mô tả endpoint legacy/UI: method, đường dẫn, quyền và thông tin điều phối. | Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL. |
| [src/models/invoice.ts](../src/models/invoice.ts) | Hóa đơn và trạng thái draft/checkout/paid, phiên bản chốt và số tiền. | Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL. |
| [src/models/order.ts](../src/models/order.ts) | Đơn món và trạng thái pending/approved/completed/rejected/cancelled. | Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL. |
| [src/models/visit.ts](../src/models/visit.ts) | Lượt ăn tại bàn và trạng thái open/closed. | Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL. |

## routes

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/routes/catalog.ts](../src/routes/catalog.ts) | Danh mục endpoint của hợp đồng legacy. | Khai báo method/path/quyền/schema/service/action → router dùng để đăng ký handler → bộ sinh tài liệu dùng cùng danh mục. |
| [src/routes/index.ts](../src/routes/index.ts) | Ghép các nhóm route dưới /api/v1. | Tạo bộ giới hạn ghi chung → gắn route tài liệu → gắn UI trước → gắn legacy sau → trả Router. |
| [src/routes/legacy.ts](../src/routes/legacy.ts) | Đăng ký URL của API legacy. | Duyệt catalog → ghép method và path với legacyController → trả Router cho ứng dụng. |
| [src/routes/ui-v1.ts](../src/routes/ui-v1.ts) | Đăng ký URL của API giao diện. | Gắn route ảnh món → đọc catalog UI → chuyển tham số URL → nhận diện đường dẫn trùng legacy → gắn uiController. |

## controllers

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/controllers/docs.controller.ts](../src/controllers/docs.controller.ts) | Trả tài liệu API dưới dạng JSON. | Nhận yêu cầu tài liệu → gọi bộ sinh OpenAPI legacy/UI → gửi JSON cho client. |
| [src/controllers/events.controller.ts](../src/controllers/events.controller.ts) | Duy trì kết nối cập nhật trạng thái SSE. | Mở luồng → gửi reset và heartbeat → mỗi 2 giây kiểm tra phiên, đọc trạng thái → gửi khi thay đổi → dọn timer khi đóng. |
| [src/controllers/legacy.controller.ts](../src/controllers/legacy.controller.ts) | Xử lý HTTP theo hợp đồng API cũ. | Xác thực → kiểm tra params/body/key → xử lý health/chứng từ hoặc gọi service legacy → trả status và JSON. |
| [src/controllers/media.controller.ts](../src/controllers/media.controller.ts) | Trả ảnh món được phép xem công khai. | Kiểm tra dishId → gọi service lấy ảnh món đang hoạt động → đặt cache header theo phiên bản → gửi WebP. |
| [src/controllers/ui.controller.ts](../src/controllers/ui.controller.ts) | Điều phối yêu cầu HTTP của khách, nhân viên và quản lý. | Chọn hợp đồng UI → lấy phiên và kiểm tra CSRF/quyền → đọc JSON hoặc multipart → gọi service theo ID endpoint → trả cookie, JSON, ảnh hoặc SSE. |

## middlewares

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/middlewares/auth.ts](../src/middlewares/auth.ts) | Cầu nối giữa yêu cầu HTTP và service xác thực. | Lấy Authorization và IP từ request → gọi authenticateCredential → trả actor hoặc lỗi. |
| [src/middlewares/cloudflare-ip.ts](../src/middlewares/cloudflare-ip.ts) | Xác định IP khách khi đứng sau proxy Cloudflare tin cậy. | Kiểm tra IP kết nối có thuộc proxy tin cậy → kiểm tra header IP khách → cập nhật thông tin request hoặc từ chối. |
| [src/middlewares/error.ts](../src/middlewares/error.ts) | Đổi lỗi nội bộ thành phản hồi HTTP an toàn. | Nhận lỗi từ handler → phân loại lỗi validation/nghiệp vụ/database → ghi thông tin cần thiết → trả lỗi theo hợp đồng UI hoặc legacy. |
| [src/middlewares/guest-rate-limit.ts](../src/middlewares/guest-rate-limit.ts) | Giới hạn thao tác ghi của thiết bị khách. | Nhận request và actor → tính khóa/bộ đếm → kiểm tra hạn mức → cho tiếp tục hoặc báo gửi quá nhanh. |
| [src/middlewares/http.ts](../src/middlewares/http.ts) | Cấu hình các middleware HTTP dùng chung. | Thiết lập proxy, Helmet, CORS → gắn request ID → giới hạn tần suất → đọc JSON và giới hạn kích hoạt khách. |
| [src/middlewares/multipart.ts](../src/middlewares/multipart.ts) | Đọc yêu cầu có file ảnh và metadata. | Multer nhận file trong giới hạn → đọc metadata → chuyển kiểu trường → xử lý ảnh chứng từ → trả body và file ảnh món. |
| [src/middlewares/session-cookie.ts](../src/middlewares/session-cookie.ts) | Chọn và đọc cookie phiên theo vai trò. | Nhận loại người dùng → chọn tên cookie → tìm giá trị trong header Cookie → trả token nếu có. |

## services

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/services/account-session.ts](../src/services/account-session.ts) | Xử lý phiên đăng nhập nhân viên/quản lý cho UI. | Kiểm tra vai trò của tài khoản → gọi nghiệp vụ đăng nhập hoặc đọc hạn phiên → trả kết quả để controller đặt cookie. |
| [src/services/authentication.ts](../src/services/authentication.ts) | Xác thực token và quyền truy cập. | Đọc Bearer token → tra phiên theo account/device/agent → kiểm tra hạn, thu hồi và mạng nhân viên → trả Actor. |
| [src/services/authorization.ts](../src/services/authorization.ts) | Kiểm tra khách chỉ thao tác trên lượt của mình. | Nhận actor và visitId → nếu là thiết bị khách, so sánh lượt sở hữu → cho tiếp tục hoặc báo lỗi quyền. |
| [src/services/context.ts](../src/services/context.ts) | Các hàng rào giao dịch dùng chung: chống ghi trùng và khóa lượt. | receipt khóa key, so hash và đọc/lưu kết quả; lockVisit khóa lượt; assertMutable kiểm tra lượt, bill và thời hạn. |
| [src/services/customer.ts](../src/services/customer.ts) | Kiểm tra thông tin khách, chữ ký QR bàn và Turnstile. | Chuẩn hóa thông tin → kiểm tra khóa QR theo bàn → gửi token Turnstile để xác minh → trả dữ liệu hợp lệ hoặc lỗi. |
| [src/services/finance.ts](../src/services/finance.ts) | Nghiệp vụ hóa đơn, ghi nhận tiền, hoàn tiền và yêu cầu in bill. | Đọc bill hoặc nhận lệnh → khóa lượt operations → giao dịch finance kiểm tra phiên bản/số tiền → lưu dữ liệu và outbox → trả kết quả. |
| [src/services/guest-session.ts](../src/services/guest-session.ts) | Tạo hoặc khôi phục phiên khách từ QR cố định tại bàn. | Kiểm tra bàn, khóa QR, thông tin khách và Turnstile → khóa lượt mở → dùng lại cookie hợp lệ hoặc tạo phiên → trả token cho controller. |
| [src/services/image.ts](../src/services/image.ts) | Kiểm tra và chuẩn hóa nội dung ảnh. | Nhận Buffer → Sharp giải mã và giới hạn pixel → xoay ảnh, thu kích thước nếu là ảnh món → xuất WebP hoặc báo lỗi. |
| [src/services/legacy.ts](../src/services/legacy.ts) | Chọn service nghiệp vụ cho API legacy. | Nhận Endpoint và Context → đọc tên service/action → gọi management/operations/finance/printing/reports → trả kết quả. |
| [src/services/management.ts](../src/services/management.ts) | Nghiệp vụ tài khoản, nhóm món, món ăn và chính sách. | Nhận action → xử lý đọc/đăng nhập hoặc mở transaction management → kiểm tra điều kiện và receipt → gọi repository → trả dữ liệu. |
| [src/services/media.ts](../src/services/media.ts) | Đọc ảnh món và cập nhật ảnh có kiểm tra phiên bản. | Đọc: tìm món đang bán rồi lấy file; cập nhật: xử lý ảnh, ghi storage → kiểm tra receipt/ETag trong transaction → cập nhật khóa ảnh. |
| [src/services/menu-outbox.ts](../src/services/menu-outbox.ts) | Chuyển sự kiện còn/hết món từ operations sang management. | Khóa lô sự kiện chưa chuyển → cập nhật món nếu sự kiện không cũ hơn dữ liệu hiện tại → đánh dấu đã chuyển → trả số sự kiện. |
| [src/services/operations.ts](../src/services/operations.ts) | Nghiệp vụ bàn, lượt buffet, vé khách, đơn món và phục vụ. | Nhận action → đọc hoặc xác định lượt liên quan → kiểm tra quyền/khóa lượt/receipt → áp dụng quy tắc → gọi repository và trả kết quả. |
| [src/services/printing.ts](../src/services/printing.ts) | Nghiệp vụ máy in, agent, công việc in và chuyển print outbox. | Quản lý máy/agent → claim công việc theo lease → ghi sending/result hoặc xử lý in lại; worker chuyển outbox với ID giữ nguyên. |
| [src/services/reports.ts](../src/services/reports.ts) | Báo cáo doanh thu, dòng tiền, khách và thời gian phục vụ. | Kiểm tra khoảng ngày → đổi sang mốc ngày kinh doanh 09:00 giờ Việt Nam → chọn truy vấn báo cáo → trả các dòng kết quả. |
| [src/services/storage.ts](../src/services/storage.ts) | Lưu và đọc file chứng từ riêng tư. | Kiểm tra base64/dung lượng/định dạng → ghi file bằng khóa UUID → ghi metadata qua repository; khi đọc kiểm tra khóa trước khi lấy file. |
| [src/services/system.ts](../src/services/system.ts) | Kiểm tra database sẵn sàng và lấy nội dung chứng từ. | Readiness thử truy vấn cả ba database; attachment tìm metadata → kiểm tra tồn tại → đọc file và trả bytes cùng loại nội dung. |
| [src/services/ui-common.ts](../src/services/ui-common.ts) | Tiện ích nghiệp vụ chung cho hợp đồng UI. | Tạo/kiểm tra CSRF, cursor và ETag → kiểm tra phiên bản bill khi ghi → tra biên nhận đúng actor khi cần khôi phục kết quả lệnh. |
| [src/services/ui-finance.ts](../src/services/ui-finance.ts) | Chuyển các lệnh thanh toán UI sang nghiệp vụ tài chính. | Chọn nhánh theo ID → kiểm tra payload/phiên bản → gọi finance → chuẩn bị VietQR/phiếu; thanh toán đủ thì thử đóng lượt và báo kết quả. |
| [src/services/ui-management.ts](../src/services/ui-management.ts) | Chuyển các API quản lý sang thao tác cấu hình và báo cáo. | Chọn ID → kiểm tra dữ liệu, phân trang hoặc ETag → gọi management/repository trong giao dịch phù hợp → trả dữ liệu cho UI. |
| [src/services/ui-operations.ts](../src/services/ui-operations.ts) | Chuyển các API khách/nhân viên sang nghiệp vụ phục vụ. | Chọn ID → kiểm tra lượt, quyền và payload → đọc trạng thái hoặc thực hiện lệnh dưới khóa/receipt → trả dữ liệu bàn, đơn, khách hoặc hỗ trợ. |
| [src/services/ui-paper.ts](../src/services/ui-paper.ts) | Xem trước và nhập đối chiếu chứng từ giấy. | Kiểm tra loại lệnh và payload → preview kiểm tra sơ bộ → commit kiểm tra lại, chạy nghiệp vụ và lưu nguồn giấy/biên nhận. |
| [src/services/ui-printing.ts](../src/services/ui-printing.ts) | Adapter UI và print agent cho hàng đợi in. | Chọn ID → kiểm tra công việc, claim/lease/quyền → gọi nghiệp vụ in hoặc ghi đối chiếu → trả công việc/tài liệu/kết quả. |
| [src/services/visit-chat.ts](../src/services/visit-chat.ts) | Chat tạm thời giữa khách và nhân viên trong một lượt. | Khóa và kiểm tra lượt/phiên → nếu đã kết thúc thì xóa chat → đọc hoặc giới hạn tần suất gửi → lưu tin vào Map và trả kết quả. Tin nhắn ở bộ nhớ tiến trình, không được lưu bền trong PostgreSQL. |

## repositories

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/repositories/account-session.repository.ts](../src/repositories/account-session.repository.ts) | Các câu SQL phục vụ vai trò tài khoản và thời hạn phiên đăng nhập. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/auth.repository.ts](../src/repositories/auth.repository.ts) | Các câu SQL phục vụ phiên khách, phiên tài khoản và print agent. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/context.repository.ts](../src/repositories/context.repository.ts) | Các câu SQL phục vụ biên nhận API, khóa lượt và điều kiện bill. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/finance.repository.ts](../src/repositories/finance.repository.ts) | Các câu SQL phục vụ hóa đơn, khoản thu/hoàn, chứng từ và print outbox. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/guest-session.repository.ts](../src/repositories/guest-session.repository.ts) | Các câu SQL phục vụ bàn, lượt đang mở và phiên thiết bị khách. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/management.repository.ts](../src/repositories/management.repository.ts) | Các câu SQL phục vụ tài khoản, phiên đăng nhập, nhóm món, món và chính sách. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/media.repository.ts](../src/repositories/media.repository.ts) | Các câu SQL phục vụ khóa ảnh và phiên bản món. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/menu-outbox.repository.ts](../src/repositories/menu-outbox.repository.ts) | Các câu SQL phục vụ hàng đợi thay đổi còn/hết món. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/operations.repository.ts](../src/repositories/operations.repository.ts) | Các câu SQL phục vụ bàn, lượt, vé, đơn, giao món và lịch sử điều chỉnh. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/printing.repository.ts](../src/repositories/printing.repository.ts) | Các câu SQL phục vụ máy in, agent, lease, lần in và outbox. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/reports.repository.ts](../src/repositories/reports.repository.ts) | Các câu SQL phục vụ dữ liệu tổng hợp báo cáo. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/storage.repository.ts](../src/repositories/storage.repository.ts) | Các câu SQL phục vụ metadata chứng từ. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/system.repository.ts](../src/repositories/system.repository.ts) | Các câu SQL phục vụ readiness và chứng từ. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/ui-common.repository.ts](../src/repositories/ui-common.repository.ts) | Các câu SQL phục vụ phiên bản hóa đơn và biên nhận lệnh UI. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/ui-finance.repository.ts](../src/repositories/ui-finance.repository.ts) | Các câu SQL phục vụ dữ liệu thanh toán và hóa đơn cho UI. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/ui-management.repository.ts](../src/repositories/ui-management.repository.ts) | Các câu SQL phục vụ cấu hình và báo cáo quản lý cho UI. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/ui-operations.repository.ts](../src/repositories/ui-operations.repository.ts) | Các câu SQL phục vụ bàn/đơn/khách/yêu cầu hỗ trợ cho UI. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/ui-paper.repository.ts](../src/repositories/ui-paper.repository.ts) | Các câu SQL phục vụ đối chiếu giấy và biên nhận. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/ui-printing.repository.ts](../src/repositories/ui-printing.repository.ts) | Các câu SQL phục vụ công việc in và đối chiếu kết quả. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/visit-chat.repository.ts](../src/repositories/visit-chat.repository.ts) | Các câu SQL phục vụ dữ liệu phiên/lượt/tài khoản để kiểm tra quyền chat. | Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service. Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool. |
| [src/repositories/database.ts](../src/repositories/database.ts) | Adapter kết nối và transaction PostgreSQL. | Tạo pool riêng cho ba database → query chuẩn hóa kết quả → transaction chạy BEGIN/COMMIT hoặc ROLLBACK trên cùng connection → close đóng pool. |
| [src/repositories/row-names.ts](../src/repositories/row-names.ts) | Đối chiếu tên bảng/cột tiếng Anh với tên vật lý tiếng Việt. | Tra bảng ánh xạ → chuẩn hóa khóa của dòng kết quả SQL → service tiếp tục dùng tên trường thống nhất. |

## validators

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/validators/schemas.ts](../src/validators/schemas.ts) | Schema Zod cho đầu vào API legacy. | Khai báo kiểu và giới hạn → controller chọn schema theo endpoint → parse chuẩn hóa hoặc ném lỗi trước khi gọi nghiệp vụ. |
| [src/validators/ui.ts](../src/validators/ui.ts) | Schema và quy tắc kiểm tra dùng chung cho API UI. | Khai báo UUID/tiền/chuỗi/query và object → controller/service parse dữ liệu → trả dữ liệu hợp lệ hoặc lỗi Zod. |

## utils

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/utils/errors.ts](../src/utils/errors.ts) | Định nghĩa lỗi nghiệp vụ và hàm kiểm tra điều kiện. | check nhận điều kiện → nếu sai ném ApiError mang status/code → middleware lỗi chuyển thành HTTP. |
| [src/utils/money.ts](../src/utils/money.ts) | Tính tiền bằng BigInt và xác định ngày kinh doanh. | Đọc tiền dạng chuỗi → tính phần thu/tiền thừa hoặc tổng vé/phí/ưu đãi → trả số tiền hoặc ngày nghiệp vụ. |
| [src/utils/network.ts](../src/utils/network.ts) | Kiểm tra IP có nằm trong mạng nhân viên được phép. | Parse IPv4/IPv6 → chuẩn hóa IPv4-mapped → so với CIDR cấu hình → trả true/false. |
| [src/utils/openapi.ts](../src/utils/openapi.ts) | Sinh đặc tả OpenAPI cho API legacy. | Đọc catalog và schema Zod → chuyển schema thành JSON Schema → dựng paths/quyền/request/response → trả tài liệu. |
| [src/utils/security.ts](../src/utils/security.ts) | Các hàm token, băm mật khẩu, hash và mã hóa biên nhận. | Sinh token hoặc nhận dữ liệu → băm/so sánh bằng scrypt, chuẩn hóa/hash nội dung, mã hóa/giải mã AES-GCM → trả kết quả. |
| [src/utils/serialization.ts](../src/utils/serialization.ts) | Chuyển dữ liệu nội bộ sang tên trường camelCase. | Duyệt Date/mảng/object → chuyển thời gian và tên khóa snake_case → giữ các giá trị thích hợp → trả dữ liệu đã chuyển. |
| [src/utils/ui-openapi.ts](../src/utils/ui-openapi.ts) | Sinh đặc tả OpenAPI cho hợp đồng UI. | Đọc catalog UI và quy ước dữ liệu → dựng mô tả endpoint/schema/bảo mật → trả tài liệu JSON. |
| [src/utils/vietqr.ts](../src/utils/vietqr.ts) | Tạo URL ảnh VietQR theo tài khoản và số tiền còn thiếu. | Kiểm tra BIN/tài khoản/số tiền → tạo URL kèm nội dung chuyển khoản → trả URL hoặc null. Tạo QR không đồng nghĩa đã xác minh tiền vào tài khoản ngân hàng. |

## views

| File | Vai trò | Luồng xử lý / cách đọc |
| --- | --- | --- |
| [src/views/json.ts](../src/views/json.ts) | Định dạng phản hồi JSON của API. | Nhận kết quả từ controller → legacy gói data/requestId; UI chuyển camelCase, gắn ETag/meta → gửi HTTP response. |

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
| [tests/architecture.test.ts](../tests/architecture.test.ts) | Kiểm tra các ranh giới kiến trúc MVC. | Đọc mã src → phân tích AST TypeScript → phát hiện SQL sai lớp hoặc import ngược → báo lỗi nếu vi phạm. |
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
| [docs/API.md](../docs/API.md) | Tài liệu API legacy được sinh từ catalog và schema. | Tra endpoint → xem quyền, đầu vào/đầu ra → mở service tương ứng; khi cần cập nhật tài liệu dùng scripts/docs.ts. |
| [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) | Hướng dẫn kiến trúc MVC mở rộng và nguyên tắc bảo trì. | Đọc trách nhiệm từng lớp → theo luồng request → nắm quy tắc transaction → áp dụng khi thêm chức năng. |
| [docs/FILES.md](../docs/FILES.md) | Bản đồ các thư mục và file chính. | Tìm nghiệp vụ → tìm đường dẫn tương ứng → mở mã nguồn và đọc ghi chú ở đầu file. |
| [docs/DATABASE-NAMES.md](../docs/DATABASE-NAMES.md) | Bảng đối chiếu tên định danh database. | Tra tên cũ/tên mới → đối chiếu SQL với trường được chuẩn hóa trong repository. |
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
