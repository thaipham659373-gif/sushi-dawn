# Chạy Sushi Dawn trên máy Windows

Cần sẵn Node.js 22, PostgreSQL 18 và 3 database rỗng `sushi_management`, `sushi_operations`, `sushi_finance`.

## Cách nhanh: VS Code (không cần gõ lệnh)

Mở thư mục `my-system` bằng VS Code (File > Open Folder), chọn "Yes, I trust the authors", rồi vào **Terminal > Run Task...**:

1. **1. Cài lần đầu**: VS Code hỏi mật khẩu postgres, gõ vào rồi Enter. Đợi đến khi hiện "XONG!". Chỉ làm một lần.
2. **2. Chạy web (backend + frontend)**: mở 2 terminal; đợi backend báo `Sushi Dawn API` và frontend báo `Ready`.
3. **3. Tạo dữ liệu mẫu + link QR**: in link QR của 5 bàn. Mở link B01 trên trình duyệt (bàn B01 đã mở sẵn lượt).

4. **Xóa dữ liệu để làm lại từ đầu**: tắt task 2 trước, rồi Run Task... > **npm** > chọn một lệnh, terminal hỏi thì gõ `XOA` rồi Enter:
   - **npm: xoa-sach:giu-mon-ban**: giữ nguyên thực đơn hiện tại, bàn (mã bàn, link QR đã in vẫn dùng được), máy in và tài khoản quản lý; xóa nhân viên, bảng giá, tài khoản nhận chuyển khoản, mọi lượt / đơn / bill / tiền.
   - **npm: xoa-sach**: tạo lại database với thực đơn 68 món gốc, 5 bàn mới B01–B05 (link QR đổi), máy in giả lập.
   - **npm: xoa-sach:trong-tron**: tạo lại database, chỉ còn tài khoản `quanly`.

   Xong thì chạy lại task 2 (và task 3 nếu cần dữ liệu mẫu).

Những lần sau chỉ cần task 2. Tắt web: bấm vào terminal rồi nhấn Ctrl+C, hoặc bấm biểu tượng thùng rác của terminal.

Tài khoản trên máy phát triển: quản lý `quanly` / `quanly-mat-khau-dev`, nhân viên `nhanvien` / `nhanvien-mat-khau-dev`.

## Cách gõ lệnh (PowerShell hoặc cmd, tại thư mục my-system)

```
node scripts/lan-dau.mjs <mật khẩu postgres>
npm run dev               (cửa sổ 1: backend)
npm run dev:frontend      (cửa sổ 2: frontend)
cd apps/backend && npx tsx scripts/seed-dev.ts   (cửa sổ 3, khi backend đang chạy)
npm run xoa-sach:giu-mon-ban   (xóa dữ liệu, giữ thực đơn và bàn; khi backend đã tắt, gõ XOA để xác nhận)
```

PowerShell báo "running scripts is disabled" khi gõ `npm`: chạy một lần `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, hoặc dùng cmd thay PowerShell.
