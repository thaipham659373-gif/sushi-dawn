> **Ghi chú đọc file:** Hướng dẫn chuyển schema sang tên tiếng Việt không dấu. Đọc phạm vi đổi tên → đối chiếu migration và dữ liệu → sử dụng hướng dẫn phù hợp với trạng thái database.

# Database tiếng Việt không dấu và cách chuyển đổi

Ba tên database giữ nguyên: `sushi_management`, `sushi_operations`, `sushi_finance`; schema vẫn là `buffet`. Không phải tạo database mang tên mới hoặc đổi DATABASE_URL chỉ vì đổi tên bảng. Backend đã sửa câu SQL sang bảng/cột tiếng Việt, ví dụ `buffet.tai_khoan`, `buffet.luot_buffet`, `buffet.hoa_don`. Bộ chuyển kết quả tại `src/repositories/row-names.ts` giữ tên trường JSON và đối tượng nghiệp vụ hiện có để frontend/cách gọi API không bị đổi theo tên vật lý.

## Nội dung đã chuyển

Đã chuyển 35 bảng nghiệp vụ gốc và 4 bảng hỗ trợ backend: tổng 39 bảng trong schema buffet, gồm 8 management, 21 operations và 10 finance. Hai view cũng được đổi tên thành `doanh_thu_theo_ngay` và `khoan_thanh_toan_hieu_luc`. Tất cả cột trong các bảng/view này có tên tiếng Việt không dấu; `id` thành `ma_id`, `username` thành `ten_dang_nhap`, `status` thành `trang_thai`, `visit_id` thành `luot_buffet_id`. Xem [bảng đối chiếu đầy đủ](DATABASE-NAMES.md) hoặc [JSON đối chiếu](database-names.json).

Các từ dùng chung được thống nhất để tránh một từ mang nhiều tên vật lý: `name` thành `ten`, `code` thành `ma`, `quantity` thành `so_luong`, `active` thành `dang_hoat_dong`. Đây là quy ước triển khai hiện tại, có khác một số tên minh họa trong tài liệu đề xuất cũ. `token`, `UUID`, `JSON`, `hash`, `vnd` là thuật ngữ kỹ thuật; tên chỉ mục/ràng buộc, giá trị trạng thái như staff/paid/cash và nội dung JSON đã lưu không bị dịch. Bảng `public.api_migrations` giữ tên kỹ thuật cũ để migration runner tiếp tục nhận diện checksum, không phải bảng nghiệp vụ.

## Database mới hoàn toàn rỗng

Trong pgAdmin 4, tạo ba database giữ đúng tên trên. Có thể chọn một trong hai cách cài: cấu hình `.env` rồi chạy `npm run db:migrate` tại my-system; hoặc mở Query Tool đúng database rồi chạy tệp sushi_management.sql, sushi_operations.sql, sushi_finance.sql tương ứng đã được viết lại tại thư mục modules nguồn. Không chạy ba tệp vào cùng một database.

Ba script cài mới đã chứa các bảng hỗ trợ backend, sửa ràng buộc nâng gói +30 phút và sổ migration với checksum khớp. Vì vậy nếu đã nhập script mới thành công, chạy `npm run db:migrate` sau đó sẽ nhận diện lịch sử và không tạo bảng lần nữa. Không chạy lại script cài mới trên database có bảng. Tạo quản lý bằng bootstrap và chạy backend theo README.

## Database tiếng Anh đã cài bằng db:migrate

Sao lưu cả ba database trước khi chuyển và dừng backend cũ để không có request đồng thời với thay đổi schema. Giữ nguyên .env rồi chạy `npm run db:migrate` tại my-system. Runner giữ nguyên checksum migration cũ, áp dụng `005_vietnamese_identifiers.sql` trong từng database. Migration dùng ALTER TABLE/VIEW RENAME và RENAME COLUMN, không DROP TABLE, không chép lại giao dịch hoặc tạo UUID mới. Sau đó khởi động lại backend đã build mới.

Mỗi database được chuyển trong transaction riêng; đây không phải một transaction chung cho cả ba database. Nếu một database báo lỗi, giữ backend dừng, xử lý lỗi và chạy lại migration để tiếp tục các database còn lại. Không sửa tệp migration đã áp dụng. Nếu có bản ghi upgrade theo quy tắc cũ chưa tăng hạn, migration sửa ràng buộc có thể từ chối: không tự ghi lại lịch sử đó, cần đối chiếu dữ liệu cụ thể.

## Database đã nhập SQL tiếng Anh thủ công, chưa có sổ migration

Sau khi sao lưu và dừng API, chạy `npm run db:adopt-legacy` tại my-system. Script kiểm tra các bảng/cột và chỉ mục gốc của cả ba database trước khi ghi nhận baseline `001_source.sql`, không tạo lại bảng hoặc xóa dữ liệu. Nếu đã có lịch sử migration, script từ chối và hướng dẫn dùng db:migrate. Sau khi adopt thành công, chạy `npm run db:migrate` để thêm phần hỗ trợ backend và đổi tên. Script chỉ hỗ trợ cấu trúc gốc khớp bộ nguồn; database đã tự sửa hoặc đổi tên một phần cần được kiểm tra riêng, không tự đoán schema.

## Tệp nguồn và sao lưu

Ba tệp SQL người dùng chỉ định đã được viết lại thành script cài mới hoàn chỉnh. Bản tiếng Anh trước khi sửa được giữ trong `modules/legacy-en/`. Các migration 001–004 bên backend vẫn giữ nguyên để bảo toàn checksum; chỉ thêm migration 005. Tài liệu SQL cũ/ERD/báo cáo ở ngoài backend có thể còn dùng tên tiếng Anh lịch sử; bảng đối chiếu là cầu nối khi đọc chúng, chưa tái vẽ toàn bộ ERD hoặc sửa mọi báo cáo Word trong công việc này.

## Kiểm chứng

Đã kiểm tra SQL cài mới của từng database có đủ tên bảng/cột tiếng Việt và ledger khớp checksum. Đã kiểm tra migration đổi tên trên ba database có dữ liệu mẫu giữ nguyên UUID và truy vấn được bản ghi sau chuyển. Các kiểm thử HTTP hiện có chạy trên schema mới và giữ hợp đồng API. Đây là PostgreSQL WASM/PGlite; chưa kết nối hoặc sửa database pgAdmin thực tế của người dùng.
