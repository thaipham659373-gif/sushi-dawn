# Giải thích migration operations

Các file SQL được chạy theo thứ tự tên bởi `scripts/migrate.ts`. File đã áp dụng được kiểm tra checksum, vì vậy ghi chú được đặt ở đây để giữ nguyên SQL. Chỉ mở đọc; không chạy SQL riêng để xem giải thích.

| File | Ý nghĩa |
| --- | --- |
| [001_source.sql](001_source.sql) | Tạo schema gốc cho bàn, lượt, vé, đơn món, phục vụ và in. |
| [002_api_receipts.sql](002_api_receipts.sql) | Tạo bảng biên nhận chống ghi trùng trong operations. |
| [003_upgrade_deadline.sql](003_upgrade_deadline.sql) | Ràng buộc nâng gói 60 lên 90 phút phải cộng đúng 30 phút. |
| [005_vietnamese_identifiers.sql](005_vietnamese_identifiers.sql) | Đổi tên bảng/cột vận hành sang tiếng Việt không dấu. |
| [006_ui_workflows.sql](006_ui_workflows.sql) | Bổ sung các bảng hỗ trợ giao diện: gọi nhân viên và đối chiếu in/giấy. |
| [007_menu_outbox.sql](007_menu_outbox.sql) | Tạo hàng đợi đồng bộ trạng thái còn/hết món. |
| [008_guest_order_edits.sql](008_guest_order_edits.sql) | Lưu lịch sử trước/sau khi khách sửa đơn đang chờ. |
| [009_table_qr_sessions.sql](009_table_qr_sessions.sql) | Cho phép phiên thiết bị không cần lời mời, phục vụ QR bàn cố định. |
| [010_customer_information.sql](010_customer_information.sql) | Bổ sung cấu trúc thông tin khách cho phiên thiết bị. |
| [011_ten_sdt_khach.sql](011_ten_sdt_khach.sql) | Thêm/chuyển tên và số điện thoại khách sang trường riêng trên phiên thiết bị. |
| [012_remove_duplicate_guest_information.sql](012_remove_duplicate_guest_information.sql) | Loại bỏ cấu trúc thông tin khách trùng sau khi chuyển sang các trường riêng. |

Luồng chung: đọc SQL → so checksum/lịch sử → chạy file chưa áp dụng trong transaction → ghi lịch sử. Các bước commit độc lập theo database.
