# Giải thích migration management

Các file SQL được chạy theo thứ tự tên bởi `scripts/migrate.ts`. File đã áp dụng được kiểm tra checksum, vì vậy ghi chú được đặt ở đây để giữ nguyên SQL. Chỉ mở đọc; không chạy SQL riêng để xem giải thích.

| File | Ý nghĩa |
| --- | --- |
| [001_source.sql](001_source.sql) | Tạo schema gốc cho tài khoản, phiên, thực đơn và chính sách. |
| [002_api_receipts.sql](002_api_receipts.sql) | Tạo bảng biên nhận chống ghi trùng trong management. |
| [005_vietnamese_identifiers.sql](005_vietnamese_identifiers.sql) | Đổi tên bảng/cột sang tiếng Việt không dấu, giữ dữ liệu. |
| [006_availability_clock.sql](006_availability_clock.sql) | Thêm mốc cập nhật còn/hết món riêng để tránh sự kiện cũ ghi đè. |

Luồng chung: đọc SQL → so checksum/lịch sử → chạy file chưa áp dụng trong transaction → ghi lịch sử. Các bước commit độc lập theo database.
