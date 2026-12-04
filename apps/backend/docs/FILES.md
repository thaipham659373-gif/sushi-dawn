Cập nhật schema 31/10/2026: backend đã dùng bảng/cột tiếng Việt không dấu. Đọc [DATABASE-VI.md](DATABASE-VI.md) và [DATABASE-NAMES.md](DATABASE-NAMES.md). Các mục mô tả migration 001–004 bên dưới là lịch sử tiếng Anh được giữ checksum; migration 005 là bước đổi tên đang áp dụng.

# Giải thích từng tệp backend và cấu hình liên quan

## Cách đọc cấu trúc

Một request giống một phiếu công việc: router xác định loại việc, middleware kiểm tra người gửi, validator kiểm tra dữ liệu, controller chọn người xử lý, service áp dụng nghiệp vụ, repository gửi câu SQL. Database là nơi lưu kết quả; response là biên nhận cho frontend. Cách chia này cho phép đổi giao diện mà vẫn giữ các quy tắc tiền và món tại backend.

Trong bản này repository cung cấp kết nối và helper dùng chung; câu SQL nghiệp vụ nằm trong service để thấy rõ phạm vi transaction. Chưa tách mỗi bảng thành một repository CRUD, vì ghi trực tiếp từng bảng có thể bỏ qua điều kiện chốt bill, số giao và lịch sử sửa sai. Căn cứ dữ liệu là [ba SQL nguồn](../../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/database/modules/README.md), còn ý nghĩa chức năng ở [requirements.md](../../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/requirements.md).

## Các tệp đầu vào và cấu hình

| Tệp tính từ my-system | Vai trò | Cách hoạt động và khi cần sửa |
|---|---|---|
| package.json | Workspace và lệnh chung | Chỉ đăng ký apps/backend vì frontend vẫn rỗng. Các lệnh dev/build/test/typecheck/migrate/bootstrap chuyển đến backend. Thêm frontend sau khi khởi tạo package hợp lệ. |
| package-lock.json | Phiên bản phụ thuộc đã giải quyết | npm ci dùng tệp này để cài nhất quán. Sinh bởi npm install; không chỉnh tay. |
| .env.example | Mẫu cấu hình không có bí mật thật | Ba URL khác database, mạng nhân viên, proxy, storage và receipt key. Sao chép thành .env rồi tự điền. |
| .gitignore | Giới hạn tệp đưa vào git | Bỏ dependencies, build, .env, storage, cache và log; tránh commit thông tin riêng. |
| .dockerignore | Giới hạn context build | Không gửi .env, storage, node_modules và cache vào Docker build. |
| compose.yaml | PostgreSQL phát triển | Một server PostgreSQL 18 giữ ba database độc lập. Cổng chỉ loopback, có healthcheck và named volume. Chưa gồm frontend/backend service. |
| infrastructure/postgres/init.sql | Tạo ba database rỗng | Docker chỉ chạy khi dữ liệu ban đầu rỗng. Không tạo bảng; bảng do migration runner quản lý. |
| README.md | Cửa vào monorepo | Liên kết tài liệu backend, trạng thái frontend và các lệnh chung. |
| apps/backend/package.json | Thư viện/lệnh backend | Express, pg, Zod, bảo vệ HTTP; TypeScript/tsx và PGlite cho phát triển/kiểm thử. Không dùng PGlite thay production PostgreSQL. |
| apps/backend/tsconfig.json | Biên dịch TypeScript | strict, NodeNext/ESM, target ES2022; chỉ src vào dist. Script và test chạy bằng tsx. |
| apps/backend/.prettierrc.json | Định dạng mã | Dấu nháy đơn, chiều rộng 100 ký tự; npm run format -w @sushi/backend định dạng src, scripts và tests. |
| apps/backend/Dockerfile | Đóng gói API | Stage đầu biên dịch, stage sau chỉ dependencies chạy và dist; chạy user node, storage riêng. Migration không tự chạy trong runtime image. |
| apps/backend/README.md | Quy trình cài và chạy | Hướng dẫn cấu hình, bootstrap, ví dụ PowerShell, luồng sử dụng và giới hạn rõ ràng. |

## Các tệp mã nguồn

| Tệp trong apps/backend | Mục đích và xử lý cụ thể | Liên hệ với các tệp khác |
|---|---|---|
| src/config/env.ts | Đọc .env ở gốc monorepo hoặc thư mục hiện hành; tập trung port/host, CORS, mạng, proxy, storage và thời hạn phiên. Không đưa mật khẩu database ra response. | database.ts lấy URL từ process.env; auth.ts dùng mạng, storage.ts dùng nơi lưu ảnh, server.ts dùng host/port. |
| src/repositories/database.ts | Khai báo Connection/Database/Databases; tạo ba pg Pool, kiểm tra không dùng cùng host/database, helper one lấy dòng đầu. transaction bắt đầu, đặt timeout, commit hoặc rollback và luôn release client. Row là boundary động của kết quả SQL, chưa có bộ sinh kiểu cột từ schema. | Tất cả service dùng kết nối này; tests/helpers.ts thay bằng ba PostgreSQL WASM với cùng giao diện. |
| src/utils/errors.ts | ApiError mang HTTP status và code; check kiểm tra điều kiện, nếu sai dừng thao tác bằng lỗi. | Service gọi check; middleware error.ts chuyển lỗi thành JSON thống nhất. |
| src/utils/security.ts | Tạo token ngẫu nhiên 32 byte; SHA-256 token; scrypt mật khẩu với salt, so sánh thời gian hằng; canonical JSON để hash request; AES-GCM mã hóa/giải mã receipt. | management/operations/printing cấp token; auth đối chiếu digest; context dùng hash và mã hóa receipt. Receipt key phải giữ ổn định khi còn cần retry. |
| src/utils/money.ts | Xử lý tiền bằng BigInt; tính phần áp dụng bill/tiền thừa; tính ngày kinh doanh 09:00; priceBill gom vé, phí và đúng một vé miễn rẻ nhất. | finance.ts tính bill và payment; domain.test.ts kiểm tra ưu đãi/giá/ranh giới ngày. |
| src/utils/openapi.ts | Chuyển schema Zod thành JSON Schema cho những kiểu đang sử dụng, rồi tạo tài liệu OpenAPI từ catalog. Điều kiện refine liên bảng không diễn đạt hết bằng JSON Schema nên có description/service kiểm tra. | app.ts trả openapi.json; scripts/docs.ts tạo bản tài liệu cố định. |
| src/validators/schemas.ts | Schema cho mọi request body và UUID/query. Cấm trường lạ, phân biệt số phần với tiền dạng chuỗi, bắt buộc các literal như verified=true/guestsLeft=true. | catalog.ts chọn schema theo action; app.ts parse trước khi gọi controller. Điều kiện trạng thái/quan hệ vẫn do service kiểm tra. |
| src/middlewares/auth.ts | Xác thực account/device/agent bằng Bearer token đúng loại. Account active và session còn hạn; thiết bị đúng lượt mở chưa thu hồi; agent active. staffNetwork hiểu IPv4/IPv6 và CIDR. ownVisit ngăn khách đọc lượt khác. | Gọi ba database theo loại token. Không có cơ chế manager tự thừa hưởng staff. app.ts cấu hình proxy tin cậy trước khi lấy req.ip. |
| src/middlewares/error.ts | Ánh xạ Zod thành 400, lỗi nghiệp vụ thành mã tương ứng, UNIQUE/FK/CHECK/lock conflict thành 409. Che SQL/stack khỏi client, ghi requestId và lỗi nội bộ để đối chiếu. | Được đặt sau toàn bộ router trong app.ts. JSON hỏng/quá lớn cũng được xử lý ở đây. |
| src/routes/catalog.ts | Danh mục duy nhất cho method/path/quyền/service/action/schema và giải thích nghiệp vụ. Đây là hợp đồng route có thể đối chiếu với tài liệu. | app.ts đăng ký handler từ catalog; docs.ts sinh bảng và schema API; controller nhận action. |
| src/controllers/api.ts | Chọn management, operations, finance, printing hoặc reports theo catalog; giữ controller mỏng, không có câu SQL hoặc tính tiền. | Service thực hiện nghiệp vụ; system endpoint như readiness/ảnh nằm tại app.ts. |
| src/services/context.ts | Kiểu Actor/Context; receipt khóa advisory theo owner/action/key, so hash request, trả kết quả cũ hoặc lưu response đã mã hóa cùng transaction. lockVisit lấy khóa hàng; assertMutable kiểm tra bill draft và hạn khi cần. | Là hàng rào chung cho ghi nghiệp vụ. Dùng api_receipts mới ở từng database thay vì ép finance receipt vào operations làm mất tính nguyên tử. |
| src/services/management.ts | Đăng nhập/đăng xuất/me, quản lý tài khoản/khóa/password; nhóm/món/available; tạo và publish chính sách. Tạo đủ 8 mức giá, kiểm tra tỷ lệ trẻ em, giữ chính sách publish bất biến qua API. | Ghi management trong transaction và receipt; auth.ts sử dụng sessions tạo ở đây. Chưa có upload ảnh món, chỉ metadata tùy chọn. |
| src/services/operations.ts | Quản lý bàn/lượt/vé, thêm/rời/sửa tuổi/vô hiệu vé, nâng/gia hạn; lời mời/máy; tạo/hủy/duyệt đơn; loại/giao/sửa lượng; yêu cầu thanh toán; đóng lượt. Mọi ghi liên quan lượt lấy khóa visits trước. | Đọc chính sách/menu từ management, kiểm tra khóa bill ở finance, tạo kitchen print_jobs trong operations. policyRate dùng giá snapshot; itemProgress dùng correction giao mới nhất; unsettled kiểm tra còn việc phục vụ. |
| src/services/finance.ts | Xem bill dự tính/chốt, tài khoản nhận tiền, chốt/hủy chốt, nhận tiền/hoàn/sửa ghi nhận, danh mục bill/chứng từ, đặt in tài liệu tiền. priceBill tính lại server, không tin total client. | Giữ khóa lượt operations khi commit finance; evidence lưu ảnh, print_outbox chuyển sang printing.ts. Web khách nhận projection không có ngân hàng/chứng từ. |
| src/services/storage.ts | Nhận ảnh chứng từ base64, kiểm tra dung lượng/magic bytes, tạo UUID làm key, ghi file quyền hạn chế, lưu SHA-256 byte thật và metadata trong finance. readEvidence chỉ đọc key UUID dưới storage. | app.ts trả ảnh sau xác thực internal, không mount static storage. Rollback có thể để file mồ côi, cần tác vụ đối chiếu trước vận hành. |
| src/services/printing.ts | Cấp/thu hồi agent, tạo simulation printer, list jobs, claim/sending/result/reprint. dispatchOutbox dùng UUID cố định khi chuyển finance→operations; SKIP LOCKED tránh hai worker nhận cùng việc. | Job hết lease thành unknown; không tự retry phần cứng. Agent Windows/driver không nằm trong backend này. Receipt bảo vệ retry từ agent/nhân viên. |
| src/services/reports.ts | Tính doanh thu từ bill paid, trừ sale_reduction ở ngày hoàn, tách dòng tiền thực nhận/trả; ngày từ 09:00 giờ Việt Nam. Báo cáo khách/thời gian bàn và thời gian chờ thực giao dùng dữ liệu hiệu lực. | Không dùng trực tiếp revenue_daily nguồn vì view đó chưa đáp ứng mốc 09:00 và bill paid. Query có khoảng thời gian và phân trang. |
| src/app.ts | Tạo Express app có thể kiểm thử mà không tự mở cổng. CORS/Helmet/rate limit/requestId; xác thực, parse body/query/UUID, kiểm tra key rồi execute. Xử lý health/OpenAPI/chứng từ và 404/lỗi cuối chuỗi. | server.ts gọi createApp, tests cũng gọi cùng app thật. Không truy vấn database ngay lúc import module. |
| src/server.ts | Khởi tạo ba pool, mở HTTP server, chạy outbox worker mỗi 3 giây có chặn chồng lượt, đóng HTTP/pool khi nhận tín hiệu dừng. | Không có migration tự động lúc start; phải chạy migrate trước. Docker runtime chạy dist/server.js được biên dịch từ đây. |

## Migration theo từng database

| Tệp trong migrations | Nội dung | Cách áp dụng và lưu ý |
|---|---|---|
| management/001_source.sql | 7 bảng tài khoản, phiên, chính sách/giá/ưu đãi và thực đơn | Bản sao nguyên văn sushi_management.sql, giữ ràng buộc/chỉ mục gốc. |
| operations/001_source.sql | 20 bảng bàn/lượt/vé/thiết bị/đơn/giao/in và chống lặp | Bản sao nguyên văn sushi_operations.sql. Không tự tạo finance hoặc management trong cùng database. |
| finance/001_source.sql | 8 bảng tài khoản ngân hàng/bill/dòng bill/sự kiện/thu/hoàn/correction/ảnh và view doanh thu gốc | Bản sao nguyên văn sushi_finance.sql. Không dùng view gốc làm doanh thu API. |
| management/002_api_receipts.sql | Receipt giao dịch quản trị | Cùng mẫu scope/hash/response JSON đã mã hóa, giữ owner/action/key để retry. |
| operations/002_api_receipts.sql | Receipt vận hành, thiết bị và agent | Dùng cùng transaction đơn/giao/in, không có bước lưu receipt sau commit riêng. |
| finance/002_api_receipts.sql | Receipt chốt/thu/hoàn/in tiền | Ghi trong finance để tránh nhận tiền xong nhưng chưa có biên nhận do operations lỗi. |
| operations/003_upgrade_deadline.sql | Sửa CHECK upgrade tăng deadline đúng 30 phút | Do người dùng xác nhận; giữ ràng buộc extension; không sửa 001 gốc. Nếu database có bản ghi upgrade theo quy tắc cũ, phải đánh giá dữ liệu trước khi áp dụng, không tự viết lại lịch sử. |
| finance/003_print_outbox.sql | Sự kiện yêu cầu in bill bền vững | Gắn invoice/phiên bản, printer UUID, snapshot và người yêu cầu; không có FK chéo sang operations. |
| finance/004_effective_payments.sql | View dữ liệu khoản thu hiệu lực | Ghép payment gốc với correction mới nhất; giữ số ghi gốc để audit, báo cáo dòng tiền/hoàn đọc giá trị hiệu lực. |

api_receipts là ba bảng hỗ trợ bổ sung, print_outbox là một bảng hỗ trợ; 35 bảng nghiệp vụ gốc vẫn được giữ. Bảng idempotency_requests gốc không bị xóa, nhưng chưa dùng cho receipt API phiên bản này vì chỉ có ở operations và không đủ để commit cùng khoản thu trong finance. Không tự cấp CRUD cho bảng audit/queue/idempotency: chúng được sinh bởi thao tác nghiệp vụ đúng điều kiện.

## Script, kiểm thử và tài liệu

| Tệp trong apps/backend | Giải thích và cách dùng |
|---|---|
| scripts/migrate.ts | Duyệt từng database, từng .sql theo tên; kiểm tra checksum trong public.api_migrations; khóa migration, bỏ wrapper BEGIN/COMMIT của bản nguồn để runner giữ transaction toàn file. Nếu lỗi dừng và rollback file hiện tại. |
| scripts/bootstrap.ts | Tạo manager đầu tiên từ biến môi trường. Khóa chung quản trị, từ chối nếu accounts đã có dữ liệu; không lưu mật khẩu trong source hoặc in ra log. |
| scripts/docs.ts | Sinh API.md và openapi.json từ đúng catalog/schema đang chạy; bổ sung bảng giải thích từng trường body. Chạy lại khi thêm/sửa endpoint. |
| tests/helpers.ts | Tạo ba PGlite với extension pgcrypto, áp dụng tất cả migration, cung cấp adapter Connection giống pg; chế độ TEST_DATABASE_MODE=postgres kết nối ba DB thử đã migrate. |
| tests/domain.test.ts | Kiểm tra quy tắc khó: miễn vé không miễn gia hạn, rời sớm vẫn tính vé, ranh giới 09:00, thu thiếu/thừa, mật khẩu và receipt không chứa token thô. |
| tests/api.test.ts | Mở app thật và gọi HTTP qua loopback; đi từ tài khoản đến đóng lượt, kiểm tra sai quyền/lượt/UUID, mã một lần, chống trùng, nâng/gia hạn, giao/loại/correction, thu bù/hoàn, outbox và agent. Không phải test driver ngân hàng/máy in. |
| docs/API.md | Giải thích từng route, quyền, tham số đường dẫn, schema và trường body, hành vi thành công/lỗi. Là tài liệu sinh lại được, không dùng để tuyên bố các chức năng chưa có. |
| docs/openapi.json | Hợp đồng OpenAPI 3.1 để nhập công cụ API; app cũng trả tại /api/v1/openapi.json. Các refine quan hệ không thay service validation. |
| docs/FILES.md | Tài liệu đang đọc; giải thích tệp, quan hệ và điểm mở rộng. |
| docs/VALIDATION.md | Bằng chứng đã kiểm tra, điều chưa kiểm tra và cách kiểm thử tiếp mà không dùng dữ liệu thật. |
| docs/validation-result.json | Kết quả kiểm tra cuối ở dạng máy đọc được: 79 endpoint, typecheck/build đạt, 23/23 kiểm tra đạt và giới hạn môi trường kiểm chứng. |

node_modules, .npm-cache, dist và storage là thư mục sinh khi cài/build/chạy/test, không phải mã nghiệp vụ cần viết tay. Tests có thể sinh ảnh chứng từ mẫu dưới storage của backend, đường dẫn này bị gitignore. Những thư mục rỗng từ cây ban đầu như frontend, shared và nginx được giữ cho bước triển khai tiếp, chưa có chức năng chạy.

## Các tệp bổ sung khi Việt hóa database

| Tệp | Vai trò |
|---|---|
| src/repositories/row-names.ts | Đối chiếu cột vật lý tiếng Việt về thuộc tính miền nghiệp vụ/JSON hiện có; áp dụng tại biên truy vấn pg và adapter kiểm thử. Không dịch ngược SQL hoặc tạo view giả bảng tiếng Anh. |
| migrations/management/005_vietnamese_identifiers.sql | Đổi tên 8 bảng management và các cột bằng ALTER RENAME. |
| migrations/operations/005_vietnamese_identifiers.sql | Đổi tên 21 bảng operations và các cột; giữ dữ liệu/khóa/quan hệ. |
| migrations/finance/005_vietnamese_identifiers.sql | Đổi tên 10 bảng finance, 2 view và các cột; view phụ thuộc bảng vẫn được PostgreSQL theo dõi. |
| scripts/vietnamese-schema.cjs | Công cụ tạo mapping, migration và script cài mới, chuyển SQL literal trong mã nguồn. Không dùng thay lệnh db:migrate; không chạy lại tùy tiện sau khi sửa schema hoặc test legacy vì đây là công cụ biến đổi nguồn. |
| scripts/adopt-legacy.ts | Kiểm tra baseline tiếng Anh đã nhập thủ công, đăng ký duy nhất 001_source.sql để runner tiếp tục mà không tạo bảng lại; không áp dụng cho schema đã đổi tên một phần. |
| tests/schema.test.ts | Kiểm tra đủ bảng/cột tiếng Việt, checksum cài mới và ba ca chuyển dữ liệu tiếng Anh sang tên Việt. |
| docs/DATABASE-VI.md | Hướng dẫn cài mới, chuyển database có migration và tiếp nhận database cài SQL tiếng Anh thủ công. |
| docs/DATABASE-NAMES.md | Bảng đối chiếu từng bảng/từng cột, quy ước tên dùng chung. |
| docs/database-names.json | Dữ liệu mapping máy đọc được để kiểm thử tên vật lý và tra cứu. |

## API cho ba giao diện, ngày 01/11/2026

| Tệp mới hoặc thay đổi | Mục đích |
|---|---|
| src/config/ui-catalog.json | Bản sao đặc tả 108 endpoint từ api-v1; giữ metadata thiết kế gốc để truy nguồn, không dùng cờ designOnly làm trạng thái triển khai hiện tại. |
| src/routes/ui-v1.ts | Đăng ký đúng đường dẫn UI; xác thực cookie hoặc agent Bearer, CSRF/Origin, multipart, ảnh/chứng từ, SSE, chọn bộ dịch cho từng nhóm. |
| src/validators/ui.ts | Kiểu UUID, tiền, query, bộ lọc, lệnh thời gian và helper tạo object strict; schema thao tác cụ thể nằm sát service tương ứng. |
| src/services/ui-common.ts | Chuẩn hóa camelCase, cursor ký HMAC, ETag/If-Match, kiểm revision và tra receipt đúng chủ thể/lệnh. |
| src/services/ui-operations.ts | Bàn/lượt/vé, sửa số người/mốc, quote nâng/gia hạn, hủy lời mời, hàng chờ/chi tiết đơn, hỗ trợ và yêu cầu thanh toán. |
| src/services/ui-management.ts | Giới thiệu công khai, menu lọc/tìm, PATCH quản trị, chính sách nháp/publish, tài khoản staff, cấu hình ngân hàng, báo cáo và đọc bill/lịch sử. |
| src/services/ui-finance.ts | Ánh xạ hợp đồng UI cho checkout, preview/in giấy, ghi khoản thu, xác nhận đủ tiền, correction và hoàn; kiểm trường/method/revision/thời điểm. |
| src/services/ui-printing.ts | Heartbeat, claim theo máy in, claimId/attempt, gia hạn lease, document, sending/result, lịch sử in và đối chiếu giấy in chưa rõ. |
| src/services/ui-paper.ts | Schema mười loại lệnh giấy, preview không ghi, mã đối chiếu/owner/hash, retry và provenance; không nhập raw rows hoặc đoán quy cách món thiếu. |
| src/services/menu-outbox.ts | Chuyển sự kiện hết món từ operations sang management, giữ sự kiện bền vững và không ghi đè trạng thái cập nhật mới hơn. |
| src/utils/ui-openapi.ts | Tạo OpenAPI riêng cho đường dẫn, quyền và mô tả trường UI; validator/service vẫn là nguồn kiểm tra đầy đủ. |
| migrations/operations/006_ui_workflows.sql | Thêm yeu_cau_ho_tro, doi_chieu_ket_qua_in, doi_chieu_giay; không dùng payment_requests để lưu hỗ trợ chung. |
| migrations/operations/007_menu_outbox.sql | Hàng đợi cập nhật còn/hết để phục vụ giao dịch liên database. |
| migrations/management/006_availability_clock.sql | Mốc cập nhật còn/hết riêng, tránh thao tác sửa tên/mô tả món vô tình làm mất sự kiện hết món đang chờ. |
| scripts/check-connection.ts | Kiểm tra chỉ đọc tên database, tài khoản và bảng mốc; che lỗi/mật khẩu kết nối. |
| scripts/inspect-schema.ts | Liệt kê bảng và checksum migration phục vụ đối chiếu trước cập nhật. |
| scripts/live-smoke.ts | Chạy HTTP GET và kiểm tra ba kết nối thật/bảng hỗ trợ, ghi live-connection.json an toàn. |
| scripts/ui-coverage.ts | Sinh bảng so sánh trước/sau 108 API, tệp handler, ui-openapi.json và ui-coverage.json từ catalog. |
| tests/ui.test.ts | Luồng cookie/CSRF, ETag/ảnh, trợ giúp, đơn/giao, xác nhận đủ riêng, quyền quản lý và kiểm đăng ký toàn bộ route. |
| docs/UI-API-COVERAGE.md | Bảng đối chiếu từng ID, method/path/actor/handler, quyết định kỹ thuật và giới hạn còn lại. |
| docs/ui-source-inventory.json | Danh mục 139 tệp văn bản nguồn đã đọc bằng chương trình trong bốn thư mục cung cấp. |
| docs/live-connection.json | Kết quả kiểm chứng kết nối và GET thật, không có URL mật khẩu hoặc khóa mã hóa. |

Lớp pg trong src/repositories/database.ts đã sửa để xử lý cả QueryResult đơn và mảng QueryResult khi chạy migration nhiều câu; có unit test riêng cho lỗi phát hiện khi áp dụng migration PostgreSQL thật.
