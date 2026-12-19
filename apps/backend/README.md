> Học mã nguồn: [Giải thích ngắn từng file backend](docs/DOC-TUNG-FILE.md).

> **Ghi chú đọc file:** Hướng dẫn chung và các ghi chú lịch sử của backend. Đọc hướng dẫn kiến trúc mới → cấu hình môi trường → chọn lệnh chạy/kiểm tra phù hợp; các đoạn lịch sử có thể mô tả phiên bản cũ.

> Cấu trúc backend đã được tổ chức lại theo MVC (models / views / controllers, cùng khung với frontend). Xem [kiến trúc và hướng dẫn bảo trì](docs/ARCHITECTURE.md) và [bản đồ mã nguồn hiện tại](docs/FILES.md). API, cấu hình và database giữ nguyên. Các mô tả kiến trúc trong phần lịch sử bên dưới có thể dùng đường dẫn cũ.

Cập nhật schema 31/10/2026: tên bảng/cột vật lý đã chuyển sang tiếng Việt không dấu. Đọc [hướng dẫn chuyển đổi](docs/DATABASE-VI.md) và [bảng đối chiếu](docs/DATABASE-NAMES.md). Các tên tiếng Anh trong phần mô tả lịch sử/API bên dưới là tên cũ hoặc trường JSON, không phải tên bảng hiện hành.

Cập nhật 01/11/2026: đã bổ sung lớp API khớp 108 đường dẫn trong bộ api-v1 cho ba giao diện, giữ tương thích 79 endpoint legacy. Đọc [đối chiếu API UI](docs/UI-API-COVERAGE.md) và [OpenAPI UI](docs/ui-openapi.json). Các giới hạn ở phần cuối tài liệu cũ như chưa có cookie, upload ảnh món, hỗ trợ, xác nhận thu đủ riêng và đối chiếu giấy đã được thay bằng phần triển khai/giới hạn cụ thể trong tài liệu mới. Không đồng nghĩa mọi design gap của bộ nguồn đã được nghiệm thu.

Ba kết nối PostgreSQL thật đã kiểm tra thành công theo `.env`, gồm sushi_management, sushi_operations, sushi_finance; tài khoản postgres, localhost:5432. Mật khẩu chỉ lưu trong `.env` bị gitignore. `npm run db:check` kiểm tra lại chỉ đọc; `npm run db:smoke` chạy các GET an toàn với database thật, không tạo dữ liệu mẫu. Migration operations/006_ui_workflows.sql và 007_menu_outbox.sql đã áp dụng để thêm bốn bảng hỗ trợ UI, giữ nguyên bảng/giao dịch hiện có.

Frontend dùng hợp đồng UI qua cookie riêng và `credentials: include`. Với POST/PATCH/PUT/DELETE dùng cookie, gửi Origin đúng và X-CSRF-Token nhận khi đăng nhập/kích hoạt, cùng Idempotency-Key khi catalog yêu cầu. Các đường dẫn trùng API legacy chọn hợp đồng UI khi có cookie phù hợp hoặc header `X-API-Contract: ui-v1`; Bearer client cũ không có header vẫn dùng hợp đồng cũ. GET `/api/v1/ui-openapi.json` xem danh mục UI, `/api/v1/openapi.json` giữ hợp đồng legacy. SSE không có replay bền vững, NV38 không tự sửa thiếu khoản áp dụng/ngày/tham chiếu gốc khi nghiệp vụ chưa chốt đối soát.

# Backend Sushi Dawn

Backend cung cấp API tài khoản, thực đơn/chính sách, bàn/lượt/vé/thiết bị, đơn/phục vụ, bill/thu/hoàn/chứng từ, hàng đợi in và báo cáo. Mỗi database có một pool riêng: management giữ cấu hình, operations giữ phục vụ, finance giữ tiền. Không nối chéo bảng bằng SQL giữa các database và không coi ba lần commit là một transaction nguyên tử.

## Nguồn thiết kế

Ba bản SQL gốc được sao chép nguyên văn vào migrations/*/001_source.sql từ [modules](../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/database/modules/README.md). Các quy tắc nghiệp vụ lấy từ [requirements.md](../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/requirements.md) và [TD08](../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/thay-doi-2026-10-24-qr-thanh-toan.md). Đường dẫn tương đối dùng khi giữ workspace gốc. Ngày 31/10/2026, người dùng xác nhận nâng gói 60→90 tăng hạn 30 phút; migration operations/003 sửa ràng buộc mà không sửa tệp gốc.

Express 5 tự chuyển lỗi từ async handler sang middleware lỗi theo [tài liệu Express](https://expressjs.com/en/5x/guide/error-handling/). Các truy vấn dùng tham số, tiền dùng bigint/chuỗi, token dùng SHA-256, mật khẩu scrypt, receipt mã hóa AES-256-GCM. Chi tiết: [API.md](docs/API.md), [FILES.md](docs/FILES.md), [VALIDATION.md](docs/VALIDATION.md), [openapi.json](docs/openapi.json).

## Chuẩn bị và cấu hình

Cần Node.js 22 trở lên và ba database PostgreSQL rỗng tên sushi_management, sushi_operations, sushi_finance. Docker là lựa chọn để tạo database phát triển; không bắt buộc nếu đã có PostgreSQL. Chạy các lệnh sau tại thư mục my-system.

```powershell
npm install
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Dán chuỗi hex vừa tạo vào RECEIPT_ENCRYPTION_KEY trong `.env`. Giữ khóa riêng; cần khóa cũ để giải mã biên nhận retry đã lưu. Đổi POSTGRES_PASSWORD và mật khẩu trong cả ba DATABASE_URL cho khớp. Nếu password chứa ký tự đặc biệt, phải mã hóa thành phần mật khẩu trong URL. `.env` bị gitignore; không commit thông tin thật.

STAFF_NETWORKS mặc định chỉ loopback cho phát triển. Trước triển khai cần thay bằng CIDR nguồn tin cậy của quán, không nhập toàn Internet. TRUSTED_PROXIES chỉ chứa IP/CIDR proxy thực sự quản lý; API không tin X-Forwarded-For nếu kết nối không đến proxy được cấu hình. Quản lý có thể truy cập từ xa, nhân viên bị giới hạn mạng ngay khi login và mỗi lần xác thực. Khách đã cấp máy có thể dùng Wi-Fi/4G/5G.

Nếu dùng Docker cho database, chạy `docker compose up -d postgres`. Compose này chỉ khởi động PostgreSQL phát triển, bind cổng 5432 vào loopback và tạo ba database khi volume lần đầu rỗng. Dữ liệu ở named volume, không tự xóa khi dừng. Chưa kiểm thử Docker trong môi trường thực hiện lần này.

## Migration và tài khoản đầu tiên

```powershell
npm run db:migrate
$env:BOOTSTRAP_USERNAME = 'quanly'
$env:BOOTSTRAP_PASSWORD = 'THAY_BANG_MAT_KHAU_RIENG_TOI_THIEU_6_KY_TU'
npm run bootstrap
Remove-Item Env:BOOTSTRAP_PASSWORD
npm run dev
```

Migration runner ghi checksum, không chạy lại file đã áp dụng; nếu file cũ bị đổi, runner báo lỗi. Mỗi file commit trong database của nó; nếu database thứ hai lỗi, sửa lỗi rồi chạy lại để tiếp tục, không khẳng định đã rollback cả ba. Các script chạy trên database rỗng hoặc database đã quản lý bởi runner; chưa có quy trình tự nhận diện bản cài thủ công đang có dữ liệu. Không chạy 001_source.sql lại trên schema đã tồn tại.

Bootstrap chỉ hoạt động nếu accounts còn rỗng, tạo manager và không in mật khẩu. Dùng API quản lý để tạo staff, chính sách với đủ 8 mức giá rồi publish, nhóm/món, bàn, máy in simulation và agent. Không có seed menu thật, tài khoản ngân hàng hoặc thông tin quán giả.

## Ví dụ gọi API đầu tiên

```powershell
$base = 'http://127.0.0.1:4000/api/v1'
$loginBody = @{username='quanly'; password='MAT_KHAU_DA_DAT'} | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -ContentType 'application/json' -Body $loginBody
$headers = @{Authorization="Bearer $($login.data.token)"; 'Idempotency-Key'=[guid]::NewGuid().ToString()}
$staffBody = @{username='nhanvien';displayName='Nhân viên';password='MAT_KHAU_NHAN_VIEN_RIENG';role='staff'} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$base/manager/accounts" -Headers $headers -ContentType 'application/json' -Body $staffBody
```

Giá trị mật khẩu trong ví dụ là chỗ cần thay, không phải tài khoản mặc định. Tạo Idempotency-Key mới cho thao tác mới; retry do mất phản hồi giữ nguyên key và nội dung. Có thể xem OpenAPI khi server chạy tại `/api/v1/openapi.json`. Mỗi API được giải thích tại [API.md](docs/API.md), bao gồm schema body, quyền, đường dẫn và file xử lý.

## Luồng cần nối vào frontend

Nhân viên đăng nhập, chọn bàn, mở lượt với số người lớn/trẻ em và gói. API tạo đủ vé, chụp chính sách, giữ một lượt mở mỗi bàn. Mỗi thiết bị khách nhận mã riêng qua invitation; activate đổi mã dùng một lần lấy device token. Khách tải menu lấy content_version, gửi đơn có Idempotency-Key, rồi xem lịch sử chung của lượt.

Nhân viên duyệt đủ từng dòng, có phần duyệt thì tạo phiếu bếp; giao từng phần hoặc loại lượng chưa giao có lý do. Khi tất cả món đã xử lý, nhân viên chốt bill; gọi mới, thêm người, nâng/gia hạn bị khóa. Khách chỉ yêu cầu thanh toán và xem bill, không nhận QR/tài khoản/chứng từ. Nhân viên đặt in tạm tính, xác minh tiền thực nhận rồi ghi payment. Chuyển thiếu thu bù cùng phương thức; thu đủ mới được đặt in paidBill, nhưng chưa tự đóng lượt. Khách rời thì close với guestsLeft=true.

## Nhất quán giữa ba database

Các thao tác liên quan lượt, đặt món, chốt/thu/hủy chốt và sửa phí đều lấy khóa hàng visits ở operations trước. Khi chốt/thu, finance commit trong lúc khóa lượt vẫn giữ; phía operations chỉ giữ khóa, không ghi thay đổi cần commit cùng finance. Nếu mất phản hồi sau finance commit, receipt trong finance cho phép retry cùng key nhận kết quả cũ. Đây là quy ước của backend; các script chỉnh dữ liệu trực tiếp bên ngoài backend không được bảo vệ bởi quy ước này.

In bill ghi print_outbox cùng transaction finance. Worker mỗi ba giây chuyển sang operations với cùng UUID, ON CONFLICT ngăn trùng sau lỗi/mất phản hồi. Outbox chỉ marked delivered sau khi operations ghi thành công. Không hứa exactly-once ở phần cứng: nếu agent không chắc đã in hay lease hết, job thành unknown và cần người kiểm tra; muốn in lại phải có lý do. Agent thật cần gọi sending trước khi gửi byte, rồi result sau khi có kết quả.

Snapshot menu/chính sách được lấy từ management và lưu vào operations; không có foreign key liên database. Chính sách đã publish không sửa qua API; món có version để phát hiện giỏ cũ. Tuy vậy không có transaction phân tán khóa cấu hình ở cả hai nơi cho đến hết đơn; thời điểm hợp lệ của snapshot là lần backend đọc management.

## Giới hạn cụ thể của bản triển khai

API bao phủ luồng online chính và các thao tác sửa nhóm tuổi, vé nhập dư, giao nhầm, số thực nhận ghi nhầm. Chưa triển khai nhập bù giấy/offline; chưa có API sửa mốc joined_at/departed_at, sửa số áp dụng bill đã ghi hoặc đổi phương thức sau chốt. Payment correction hiện chỉ sửa số thực nhận và tiền thừa, giữ số áp dụng bill; hoàn giảm doanh thu phải dùng refund sale_reduction. Các giới hạn này được công khai để tránh ghi đè lịch sử hoặc tự mở quyền gọi sai.

Ảnh chứng từ được tải dạng base64, kiểm tra định dạng/magic bytes và lưu ngoài public, đọc qua endpoint có xác thực. Chưa có bộ giải mã ảnh để xác nhận toàn bộ tệp/loại bỏ metadata. Nếu transaction rollback sau khi ghi tệp, có thể còn tệp mồ côi; cần tác vụ đối chiếu storage trước vận hành thật. Ảnh món hiện nhận khóa metadata tùy chọn; chưa có upload/serve ảnh món hoàn chỉnh. Phiếu tạm tính cung cấp dữ liệu ngân hàng/mã bill/số thiếu cho agent tạo QR giấy; chưa tích hợp bộ sinh VietQR hoặc driver in thật, không tự xác minh ngân hàng.

Chưa triển khai agent Windows thực tế, LAN driver, gia hạn lease/heartbeat chuyên biệt, màn hình frontend, HTTPS/Nginx thực tế, backup/restore và giám sát. Có token agent, claim/sending/result và simulation printer để tích hợp bước tiếp theo. Không coi mã backend và PostgreSQL WASM là hệ thống đã sẵn sàng khai trương.

## Kiểm tra và build

```powershell
npm run typecheck
npm run build
npm test
npm run docs -w @sushi/backend
```

Mặc định test dùng ba PostgreSQL WASM độc lập (PGlite), chạy SQL và các API qua HTTP thật tại loopback; không dùng dữ liệu quán. Chạy PostgreSQL server thật cần ba database thử riêng, áp dụng migrations rồi cấu hình TEST_DATABASE_MODE=postgres và ba URL tới database thử. Không trỏ bài test vào dữ liệu thật: test thêm tài khoản, chính sách, giao dịch và không tự dọn bảng. Các kiểm thử đa kết nối/mất mạng thật và Docker chưa được xác nhận trong lần này.

Build tạo dist/server.js. Dockerfile dùng context my-system: `docker build -f apps/backend/Dockerfile -t sushi-backend .`; cần áp dụng migration bằng công cụ phía phát triển trước, truyền ba URL/receipt key/network qua biến môi trường và gắn storage riêng khi chạy container. Backend container cần URL hostname database thực tế, không dùng localhost của container để trỏ sang máy chủ khác.

## QR entry and automatic checkout

Set TABLE_QR_SECRET, TURNSTILE_SECRET_KEY and PUBLIC_WEB_URL in my-system/.env.
For fresh databases run the SQL in apps/database and then run npm run db:migrate from my-system.
For an existing installation run the migration command against its configured databases.
Operations migration 011 copies existing guest information from the 010 schema.

A manager gets the printed table link from GET /api/v1/manager/tables/{tableId}/qr.
The guest page uses k from that link when calling CC02, then sends tableCode, tableKey,
guestName, phoneNumber and turnstileToken to KH01. The frontend keeps the guest cookie
and calls KH02 to restore the session and CSRF token. See [API.md](docs/API.md) for the API contract.

UI payment endpoints NV36 and NV37 queue the receipt when paid and close the visit.
NV12 is the fallback if the result includes visitClosed: false and visitCloseError.

## Cloudflare visitor IP

Leave CLOUDFLARE_TRUSTED_PROXIES empty locally. For direct Cloudflare ingress, set it to the official Cloudflare IPv4/IPv6 CIDRs. For a private reverse proxy, list only its address and require it to forward CF-Connecting-IP exclusively from verified Cloudflare ingress. Missing or invalid visitor headers are rejected in this mode.

## Cloudflare Tunnel

Run the tunnel connector on the backend host with the origin bound to loopback.
Set CLOUDFLARE_TRUSTED_PROXIES=127.0.0.1,::1 and set STAFF_NETWORKS to the public IP CIDRs of the restaurant.
Production requires a trusted proxy and will reject a loopback-only staff network.
SSE_HEARTBEAT_MS defaults to 25000. Test the actual tunnel before deployment.
