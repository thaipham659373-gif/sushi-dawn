# Giải thích migration finance

Các file SQL được chạy theo thứ tự tên bởi `scripts/migrate.ts`. File đã áp dụng được kiểm tra checksum, vì vậy ghi chú được đặt ở đây để giữ nguyên SQL. Chỉ mở đọc; không chạy SQL riêng để xem giải thích.

| File | Ý nghĩa |
| --- | --- |
| [001_source.sql](001_source.sql) | Tạo schema gốc cho tài khoản nhận tiền, hóa đơn, thanh toán, hoàn tiền và chứng từ. |
| [002_api_receipts.sql](002_api_receipts.sql) | Tạo bảng biên nhận chống ghi trùng trong finance. |
| [003_print_outbox.sql](003_print_outbox.sql) | Tạo outbox lưu yêu cầu in cùng giao dịch tài chính. |
| [004_effective_payments.sql](004_effective_payments.sql) | Tạo view khoản thu hiệu lực, áp dụng lần hiệu chỉnh mới nhất. |
| [005_vietnamese_identifiers.sql](005_vietnamese_identifiers.sql) | Đổi tên bảng/cột tài chính sang tiếng Việt không dấu. |
| [006_thanh_toan_ket_hop.sql](006_thanh_toan_ket_hop.sql) | Đổi ràng buộc tài khoản/snapshot hóa đơn để hỗ trợ thanh toán kết hợp. |
| [007_ma_bin_ngan_hang.sql](007_ma_bin_ngan_hang.sql) | Thêm BIN ngân hàng và bổ sung BIN Vietcombank vào dữ liệu phù hợp. |

Luồng chung: đọc SQL → so checksum/lịch sử → chạy file chưa áp dụng trong transaction → ghi lịch sử. Các bước commit độc lập theo database.
