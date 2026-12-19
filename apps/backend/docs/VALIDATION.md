> **Ghi chú đọc file:** Ghi chép kiểm chứng và giới hạn tại các thời điểm trước. Đọc thời điểm/phạm vi từng kết quả → phân biệt thử nghiệm PGlite với PostgreSQL/hardware thực tế.

Cập nhật schema 31/10/2026: backend đã dùng bảng/cột tiếng Việt không dấu. Đọc [DATABASE-VI.md](DATABASE-VI.md) và [DATABASE-NAMES.md](DATABASE-NAMES.md). Các mục mô tả migration 001–004 bên dưới là lịch sử tiếng Anh được giữ checksum; migration 005 là bước đổi tên đang áp dụng.

Cập nhật kiểm chứng ngày 01/11/2026: đã kết nối thật cả sushi_management, sushi_operations và sushi_finance tại localhost:5432 bằng cấu hình người dùng lưu trong .env. Đã áp dụng operations/006_ui_workflows.sql, operations/007_menu_outbox.sql và management/006_availability_clock.sql trên PostgreSQL thật. Các GET /health/live, /public/restaurant và /ui-openapi.json đều trả 200 khi app kết nối ba database này; kết quả an toàn ở [live-connection.json](live-connection.json). Không thêm tài khoản/món/giao dịch mẫu vào database người dùng để chạy kiểm thử.

Các kiểm thử nghiệp vụ đầy đủ vẫn chạy trên ba PGlite độc lập và HTTP thật; không đồng nghĩa toàn bộ hành vi nhiều kết nối đã được thử trên PostgreSQL server. Tài liệu [UI-API-COVERAGE.md](UI-API-COVERAGE.md) phân biệt 108 đường dẫn UI, 83 cặp method/path mới, 25 đường dẫn cũ cần bổ sung hợp đồng và các giới hạn NV38/SSE/đối chiếu giấy.

# Kiểm chứng backend

## Môi trường và phương pháp

Lần xây dựng ngày 31/10/2026 sử dụng Node.js 24.21.0 và TypeScript strict. Đã cài dependencies thực tế và ghi package-lock.json. Các bài kiểm thử tích hợp chạy cùng Express app thật qua HTTP loopback với ba PostgreSQL WASM độc lập dùng PGlite/pgcrypto và toàn bộ migration trong dự án. Đây là SQL engine PostgreSQL chạy dạng WASM, không phải mock truy vấn trả dữ liệu định sẵn.

PostgreSQL WASM có cơ chế kết nối/đồng thời khác máy chủ pg Pool nhiều kết nối. Kết quả này xác nhận được cú pháp/ràng buộc SQL và luồng HTTP đã đi qua, chưa chứng minh chịu tranh chấp nhiều kết nối, mất mạng hoặc phục hồi sau khi process chết. Máy hiện tại chưa có psql/Docker được xác nhận, nên chưa chạy PostgreSQL server/Docker hoặc máy in thật. Không dùng kết quả này để khẳng định vận hành production.

## Lệnh kiểm tra

| Lệnh tại my-system | Ý nghĩa | Bằng chứng |
|---|---|---|
| npm run typecheck | Kiểm tra kiểu src | Đạt ở lần kiểm tra cuối, sau định dạng mã và bổ sung API. |
| npm run build | Biên dịch backend thành dist | Đã chạy đạt; không thay việc chạy DB thật. |
| npm test | Unit và HTTP/SQL integration | Đạt 23/23 kiểm tra: 17 nghiệp vụ/API và 6 cài SQL tiếng Việt hoặc đổi tên giữ dữ liệu. Kết quả ở validation-result.json. |
| npm run docs -w @sushi/backend | Sinh tài liệu theo catalog thật | API.md và openapi.json phải có đủ mọi route đăng ký. |

## Phạm vi thử nghiệm nghiệp vụ

Kiểm thử hiện đi qua xác thực và sai quyền, mở lượt có đủ vé, ngăn mở trùng bàn, kích hoạt một lần, ngăn truy cập lượt khác, nâng gói tăng đúng 30 phút, gia hạn, idempotency đúng/sai nội dung, duyệt một phần, chặn chốt khi còn món, ngăn giao vượt, sửa giao, loại phần còn lại, khóa gọi sau chốt, không lộ ngân hàng trên web khách, ảnh chứng từ bắt buộc, chuyển thiếu/bù, không hủy chốt sau nhận tiền, hoàn thừa có giới hạn, outbox gửi lặp, agent in, báo cáo và đóng lượt thu hồi phiên. Unit kiểm tra thêm ưu đãi và ngày kinh doanh 09:00.

Không phải mọi endpoint đều đã có ca HTTP riêng. Sửa tuổi/vé nhập dư, payment correction và xử lý yêu cầu thanh toán đã được gọi trong kiểm thử cuối. Các nhánh sửa/khóa tài khoản, cập nhật nhóm/món, lỗi disk storage và một số nhánh lease/in lại vẫn cần bổ sung ca chuyên biệt. Tài liệu không suy từ build thành các nhánh này đã chạy đúng.

## Kiểm thử tiếp trên PostgreSQL server

Chuẩn bị ba database thử riêng rỗng, cấu hình ba URL tương ứng, chạy migration bằng npm run db:migrate, sau đó đặt TEST_DATABASE_MODE=postgres trước npm test. Test tạo dữ liệu kiểm thử nhưng không xóa bảng sau chạy; vì vậy chỉ dùng database dùng một lần và tạo lại môi trường cho lần chạy tiếp. Không chạy trên database đang phục vụ quán.

Cần bổ sung bài thử ít nhất hai kết nối đồng thời: hai lần mở cùng bàn; gửi món đối đầu checkout; hai khoản thu cùng bill; hai agent claim cùng phiếu; thu hồi máy đối đầu gửi đơn; gửi response thất bại sau finance commit rồi retry cùng key. Cần dừng process giữa ghi operations và đánh dấu outbox delivered để chứng minh replay không nhân đôi job. Những trường hợp này chưa được thay thế bởi test PGlite tuần tự.

Trước vận hành thật còn phải kiểm tra network/proxy ở quán, HTTPS, ảnh private và file mồ côi, backup/restore cả SQL và ảnh, máy in LAN/model/khổ giấy, driver/agent Windows và xác minh QR giấy. Ngân hàng vẫn được nhân viên đối chiếu thủ công; API không có tích hợp xác nhận giao dịch tự động.
