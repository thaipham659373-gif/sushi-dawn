# Frontend Sushi Dawn (Next.js)

Next.js 16 + React 19 + TypeScript, CSS Modules, không dùng thư viện giao diện. Một app chạy cổng 3000 cho cả ba phần:

| Đường dẫn | Phần | Trạng thái |
|---|---|---|
| `/ban/<mã bàn>?k=<khóa>` | Web khách (link trên QR dán ở bàn) | Xong 5 màn (24/11) |
| `/nhan-vien` | Web nhân viên | Xong 5 đợt (24/11): bàn, mở lượt, đơn & giao món, còn/hết, chat, khách & thời gian, thiết bị, thanh toán, hàng đợi in, đối chiếu giấy. Giao diện điện thoại (26/11): thanh điều hướng ở đáy (Bàn ăn, Đơn, Giao món, Thanh toán, Thêm), bàn xếp 2 cột chạm cả thẻ, đơn / còn-hết gọn |
| `/quan-ly` | App quản lý (PWA) | Xong 5 đợt (25/11): đăng nhập, nhận chuyển khoản, tài khoản nhân viên, bàn & mã QR, thực đơn, gói & chính sách, bill & giao dịch, báo cáo (tổng quan, doanh thu, tiền vào / ra, khách, thời gian phục vụ), cài app lên điện thoại |

Màu, chữ và bố cục theo `01-khach-hang/DESIGN.md`, `02-nhan-vien/DESIGN.md`, `03-quan-ly/DESIGN.md` và canvas thiết kế (các bảng `Main`, `khach-*`, `nv-*`).

## Chạy thử trên máy

Cần PostgreSQL đang chạy và `.env` ở thư mục gốc (xem `apps/backend/README.md`).

```bash
# 1. Backend (thư mục gốc dự án)
npm install
npm run db:migrate
BOOTSTRAP_USERNAME=quanly BOOTSTRAP_PASSWORD=mat-khau-it-nhat-12 npm run bootstrap
psql -d sushi_management -f imports/sushi-menu/02_thuc_don_68_mon.sql   # hoặc chạy file này trong pgAdmin
node imports/sushi-menu/install-images.mjs
npm run dev                       # backend ở http://127.0.0.1:4000

# 2. Dữ liệu mẫu: 5 bàn, nhân viên, bảng giá, mở lượt bàn B01, in link QR từng bàn
cd apps/backend
BOOTSTRAP_USERNAME=quanly BOOTSTRAP_PASSWORD=mat-khau-it-nhat-12 npx tsx scripts/seed-dev.ts

# 3. Frontend (cửa sổ khác, thư mục gốc)
cp apps/frontend/.env.example apps/frontend/.env.local
npm run dev:frontend              # http://localhost:3000
```

Mở link QR của B01 mà seed in ra. B02–B05 chưa mở lượt nên sẽ hiện màn "Bàn chưa mở".

**Web nhân viên:** mở `http://localhost:3000/nhan-vien`, đăng nhập bằng tài khoản `nhanvien` mà seed-dev tạo. Mở lượt một bàn ở đây rồi quét/mở link QR của bàn đó là vào được web khách. Seed-dev cũng tạo máy in giả lập `BEP-01`: duyệt đơn cần có máy in (phiếu bếp chỉ nằm trong hàng đợi in, không in ra giấy).

Trên PowerShell đặt biến môi trường bằng `$env:BOOTSTRAP_USERNAME='quanly'` trước lệnh.

**Thử bằng điện thoại cùng Wi-Fi:** xem IP máy tính bằng `ipconfig` (dòng IPv4 Address của Wi-Fi), mở `http://<IP máy tính>:3000/...` và thêm đúng địa chỉ đó vào `CORS_ORIGIN` trong `.env` của backend, ví dụ `CORS_ORIGIN=http://localhost:3000,http://192.168.1.10:3000`, rồi chạy lại task 2. Không thêm thì mọi thao tác ghi báo lỗi "Địa chỉ trang không khớp" (`CSRF_ORIGIN`). `next.config.ts` đã có `allowedDevOrigins` cho các dải IP mạng nội bộ (192.168.x.x, 10.x.x.x, 172.x.x.x), vì Next 16 mặc định chặn tài nguyên dev khi mở bằng địa chỉ khác localhost. Lần đầu Windows có thể hỏi cho Node.js qua tường lửa: chọn cho phép mạng Private.

**App quản lý:** mở `http://localhost:3000/quan-ly`, đăng nhập bằng tài khoản quản lý đã tạo ở bước bootstrap. Cài thành app được khi mở bằng `localhost` hoặc `https` (xem mục "Cài app quản lý" bên dưới).

**Turnstile khi phát triển:** `.env.example` dùng site key test `1x00000000000000000000AA` (luôn qua). Backend dùng secret test tương ứng `1x0000000000000000000000000000000AA`. Khi có tên miền thì thay cả hai bằng khóa thật.

## Cấu trúc

```
app/
  layout.tsx, globals.css        font Be Vietnam Pro, màu, nút .btn dùng chung
  page.tsx                       trang gốc (khách mở tên miền không qua QR)
  ban/[maBan]/
    page.tsx, EntryScreen.tsx    vào bàn: kiểm tra QR (CC02) → tên + SĐT + Turnstile → KH01
    ket-thuc/                    phiên máy đã kết thúc (thanh toán xong hoặc bị thu hồi)
    (trong-ban)/                 các trang sau khi vào bàn, dùng chung phiên + khung
      layout.tsx
      GuestProvider.tsx          phiên khách: KH02 + SSE, hook useGuest()
      GuestShell.tsx             thanh trên (Gọi nhân viên) + thanh dưới 4 tab
      thuc-don/                  ✅ thực đơn, giỏ, gửi đơn (MẪU để làm các màn khác)
      don/                       ✅ Đơn đã gọi (24/11)
      hoa-don/                   ✅ Hóa đơn (24/11)
      chat/                      ✅ Chat với quầy (24/11)
  nhan-vien/
    dang-nhap/                   ✅ S01 đăng nhập (XT01, giao diện ở components/noi-bo); đã đăng nhập thì tự vào trong
    NetworkDenied.tsx            S02 báo cần mạng quán (lỗi NETWORK_DENIED)
    (lam-viec)/                  các trang cần phiên nhân viên, dùng chung khung sidebar
      layout.tsx
      StaffProvider.tsx          phiên nhân viên: XT03 + danh sách bàn NV01 + SSE HT02, hook useStaff()
      StaffShell.tsx             sidebar (số việc trên menu), thanh trên, đăng xuất
      table-status.ts            đọc trạng thái bàn (nhãn, việc cần làm)
      AssistancePanel.tsx        Khách gọi nhân viên: Tiếp nhận (NV27) → Đã hỗ trợ xong (NV28)
      page.tsx, TablesScreen.tsx ✅ S03 Bàn ăn
      use-command.ts             gửi lệnh ghi: giữ Idempotency-Key khi bấm lại, báo lỗi, tải lại bàn
      ReasonInput.tsx            ô lý do có lý do mẫu + ô số phần − / +
      ban/[maBan]/               ✅ S05 chi tiết bàn: tổng quan, đơn của bàn, chat với khách (NV47–48)
        TableHead.tsx            đầu trang + tab Tổng quan / Khách & thời gian / Thiết bị
        mo-luot/                 ✅ S04 mở lượt (NV03)
        khach-thoi-gian/         ✅ S09–S15 thêm khách (NV05), khách rời theo vé (NV06), sửa nhầm (NV07),
                                    nâng 60→90 (NV09), gia hạn 30/60 (NV10), xem trước phí (NV08)
        thiet-bi/                ✅ S06/S08 máy khách (NV13), thu hồi (NV16), sửa tên/SĐT (NV49)
        bill/                    ✅ S25–S35 chốt bill (NV32), hủy chốt (NV33), phiếu tạm tính/thu bù + QR (NV34/35),
                                    thu tiền mặt / chuyển khoản kèm ảnh (NV36), xác nhận đủ (NV37), sửa khoản (NV38),
                                    hoàn tiền (NV39), đóng lượt (NV12)
      don/                       ✅ S16 đơn gọi món (NV17), lọc ?ban=B03
        [orderId]/               ✅ S17–S19 duyệt / duyệt một phần / từ chối / khách nhờ hủy (NV19, NV20)
                                    ✅ S20–S23 ghi giao, loại phần chưa giao, sửa lượng giao (NV24, NV21, NV25)
      giao-mon/                  ✅ các phần chưa giao của mọi bàn, ghi giao nhanh
      con-het/                   ✅ S24 còn / hết món (NV22, NV23)
      bill-utils.ts              tên loại phiếu in, đọc số tiền từ ô nhập
      thanh-toan/                ✅ yêu cầu thanh toán (NV29/30), bàn chờ thu, bàn đã thu chờ đóng lượt
      hang-doi-in/               ✅ S36–S38 hàng đợi in (NV41/42), kiểm tra giấy (NV44), in lại (NV43)
      doi-chieu/                 ✅ S40 đối chiếu phiếu giấy (NV45 kiểm tra, NV46 ghi nhận)
  quan-ly/
    layout.tsx, PwaRegister.tsx  PWA cho cả /quan-ly: manifest, biểu tượng, đăng ký service worker, bắt sự kiện cài app
    dang-nhap/                   ✅ M01/M02 đăng nhập quản lý (XT02, cookie riêng sd_manager, vào được từ xa)
    (quan-tri)/                  route group: mọi trang cần phiên quản lý
      ManagerProvider.tsx        phiên XT04 + csrf, 401 → đăng nhập; useManager(), notify
      ManagerShell.tsx           sidebar "Quản trị & báo cáo"; dải báo mất mạng (M27)
      use-manager-command.ts     lệnh ghi giữ Idempotency-Key khi bấm lại, trả lỗi để hiện cạnh form
      CopyButton.tsx             nút sao chép (mật khẩu, link QR)
      page.tsx, OverviewScreen   ✅ M03 tổng quan kinh doanh (QL01) + doanh thu 7 ngày (QL02) + lối tắt quản trị;
                                    mất mạng thì hiện số đã tải lần trước kèm giờ tải
      _report/                   dùng chung cho báo cáo (thư mục có `_` không thành đường dẫn): chọn kỳ ngày kinh
                                    doanh (period.ts, PeriodPicker), biểu đồ cột (BarChart)
      doanh-thu/                 ✅ M04/M05 doanh thu thuần theo ngày / tháng / năm (QL02), hoàn giảm giá (QL03)
      tien-vao-ra/               ✅ M06 tiền vào, tiền trả khách, chia tiền mặt / chuyển khoản, từng giao dịch (QL03)
      khach-hang/                ✅ M10 khách đã tham gia, người lớn / trẻ em, lượt buffet (QL04)
      thoi-gian/                 ✅ M11 thời gian dùng bàn (QL05) và M13 thời gian chờ món theo món (QL06)
      cai-dat/                   ✅ M26 cài app (nút cài hoặc hướng dẫn Android / iPhone / máy tính), tài khoản
                                    đang đăng nhập + hạn phiên, quyền của vai trò quản lý
      nhan-vien/                 ✅ M23–M25 tài khoản nhân viên: tìm, lọc, tạo (QL28), sửa tên / khóa / mở
                                    (QL29, If-Match), đặt lại mật khẩu (QL30, đăng xuất mọi máy)
      thuc-don/                  ✅ M14–M17 thực đơn: món theo nhóm, tìm / lọc, lưu trữ / khôi phục (QL14, QL17)
        mon-moi/, [dishId]/      thêm / sửa món (QL15, QL16, QL17 If-Match), ảnh món tùy chọn (QL18 thay, QL19 gỡ)
        nhom/                    M16 nhóm món: thêm, đổi tên / thứ tự, lưu trữ / khôi phục (QL11–QL13)
      bill/                      ✅ M07 tra cứu bill: mã, kỳ ngày kinh doanh (09:00 → 09:00), trạng thái (QL07)
        [invoiceId]/             M08/M09/M12 chi tiết bill: dòng tính tiền, khoản thu + lịch sử sửa, hoàn tiền,
                                    ảnh chứng từ (QL08, QL10), lượt bàn: mốc, khách, diễn biến, món (QL09). Chỉ xem
      chinh-sach/                ✅ M18 bảng giá đang áp dụng + các phiên bản (QL20, QL21), tạo nháp sao chép
                                    bản hiện hành (QL22)
        [policyId]/              M19–M21 soạn nháp: giá người lớn, trẻ em (giá trẻ tự tính), đợt ưu đãi lễ
                                    (QL23 If-Match); M20 xem lại & công bố ngay / hẹn giờ (QL24); bản đã công bố chỉ xem
      ban/                       ✅ bàn & mã QR cố định (QL32, QL31): QR tạo trong trình duyệt (thư viện qrcode),
                                    in một bàn hoặc tất cả (4 thẻ / A4)
      nhan-chuyen-khoan/         ✅ M22 tài khoản nhận tiền (QL25 xem, QL26 lưu với If-None-Match / If-Match),
                                    chọn ngân hàng theo mã BIN, xác nhận đối chiếu, QR quét thử
components/                      Brand (logo, mã bàn), Turnstile
  noi-bo/                        dùng chung cho web nhân viên và app quản lý (chỉ giao diện, quyền vẫn tách riêng):
    LoginForm.tsx, login.module.css   màn đăng nhập; role="staff" gọi XT01, role="manager" gọi XT02
    shell.module.css             khung sidebar, thanh trên, thông báo; phần điện thoại / khi in viết riêng theo
                                    data-role="staff" | "manager" mà StaffShell / ManagerShell gắn lên khung
    ui.module.css                đầu trang, thẻ chỉ số, nhãn trạng thái, bộ lọc, khung nội dung
    session.tsx                  kiểm tra phiên (XT03 / XT04), màn chờ, thông báo nhỏ — StaffProvider / ManagerProvider dùng
public/
  quan-ly-sw.js                  service worker app quản lý (đặt ở gốc để phạm vi là /quan-ly)
  quan-ly/                       manifest.webmanifest, biểu tượng 192 / 512 / maskable / apple-touch, offline.html
lib/
  api.ts                         gọi API (xem "Quy ước")
  errors.ts                      mã lỗi → câu tiếng Việt
  guest-types.ts                 kiểu dữ liệu khách theo phản hồi thật của backend
  staff-types.ts                 kiểu dữ liệu nhân viên (bàn, lượt, vé, yêu cầu hỗ trợ…)
  manager-types.ts               kiểu dữ liệu quản lý (phiên, nhân viên, bàn, thực đơn, chính sách, bill, báo cáo)
  install-prompt.ts              bắt sự kiện cài app (beforeinstallprompt), kiểm tra đang mở bằng app
  banks.ts                       danh sách ngân hàng + mã BIN (VietQR), chuẩn hóa tên chủ tài khoản
  password.ts                    tạo mật khẩu ngẫu nhiên dễ đọc cho nhân viên (≥ 12 ký tự)
  format.ts                      giờ VN, số phút còn lại, tiền VND
  fetch-all.ts                   đọc nối các trang của API danh sách (nextCursor)
  bill.ts                        gộp dòng bill, tên phương thức thanh toán (nhân viên + quản lý)
  local.ts                       localStorage (giỏ, link QR gần nhất, tên/SĐT lần trước)
next.config.ts                   chuyển /api/* sang backend
```

`(trong-ban)` có ngoặc là *route group*: không thêm gì vào URL, `/ban/B01/thuc-don` vẫn là `/ban/B01/thuc-don`.

## Quy ước

**Gọi API:** luôn dùng `api()` trong `lib/api.ts`, không gọi `fetch` trực tiếp.

```ts
const { csrf } = useGuest();
const orders = await api<Page<Order>>('GET', '/guest/current/orders');
await api('POST', `/guest/current/orders/${id}/cancel`, { csrf, body: { reason: null } });
```

- Đường dẫn bỏ phần `/api/v1`. Hàm tự gửi `X-API-Contract: ui-v1` và tự tạo `Idempotency-Key` cho lệnh ghi.
- Kết quả trả về là phần `data` (null nếu backend không gửi dữ liệu).
- Lệnh ghi của khách cần `csrf` (lấy từ `useGuest()`).
- Lỗi ném `ApiError` có `status`, `code` và `message` tiếng Việt, hiện thẳng cho khách bằng `errorText(error)`. Gặp mã mới thì thêm câu vào `lib/errors.ts`.
- Khi bấm "gửi lại" sau lỗi mạng, giữ nguyên `idempotencyKey` của lần đầu để backend không tạo trùng. Xem cách làm ở `send()` trong `MenuScreen.tsx`.

**Phiên khách:** trang trong `(trong-ban)` gọi `useGuest()` để có `session` (bàn, lượt, tên khách, `canOrder`, `orderDeadline`, `chatLastMessageAt`…), `csrf`, `now()` (giờ theo máy chủ), `refresh()` và `notify(text)` (hiện thông báo nhỏ). GuestProvider tự lo SSE:

- Có thay đổi thì `session` tự cập nhật.
- Lượt đóng hoặc máy bị thu hồi thì tự chuyển sang `/ket-thuc`.

**Phiên nhân viên:** trang trong `nhan-vien/(lam-viec)` gọi `useStaff()` để có `account`, `csrf`, `tables` (NV01, tự cập nhật qua SSE HT02), `version` (tăng mỗi khi danh sách bàn đổi, dùng làm điều kiện tải lại dữ liệu riêng của màn), `now`, `refreshTables()`, `notify(text, 'ok' | 'error')` và `logout()`. Hết phiên (401) thì tự về trang đăng nhập rồi quay lại đúng trang đang mở. Đường dẫn bàn dùng mã bàn (`/nhan-vien/ban/B03`), đổi sang id bàn bằng `tables`.

**Không có trong SSE:** backend chỉ báo khi lượt đổi. Đơn được duyệt/giao, bill đổi hay tin chat mới (ngoài `chatLastMessageAt`) không có sự kiện riêng. Trang Đơn và Hóa đơn nên tải lại mỗi 10–15 giây và khi quay lại tab, giống cách `MenuScreen` tải lại thực đơn.

**Giao diện:** mỗi màn một file `.module.css` cạnh component, dùng biến màu trong `globals.css` (`var(--forest)`, `var(--action)`…).

- Nút chính dùng class toàn cục `btn`, nút phụ thêm `btn-ghost`.
- Hiệu ứng vào màn dùng `fade-up d1…d5`.
- Lưu ý: `@keyframes` viết trong file `.module.css` bị đổi tên theo file, nên keyframes dùng trong file nào thì khai báo trong file đó.

## Làm tiếp web khách

Làm theo mẫu `thuc-don/MenuScreen.tsx`: `'use client'`, `useGuest()`, `api()`, CSS module riêng; `page.tsx` chỉ render component.

### 1. Đơn đã gọi — `(trong-ban)/don/` (đã làm 24/11, xem OrdersScreen.tsx)

- KH04 `GET /guest/current/orders` trả `{ items, nextCursor }`. Mỗi đơn có:
  - `id`, `status` (`pending` / `approved` / `completed` / `cancelled`…), `receivedAt`, `note`, `guestName` (người gọi), `creatorSessionId`;
  - `items[]` gồm `dishNameSnapshot`, `portionSpecSnapshot`, `requestedQuantity`, `approvedQuantity`, `served`, `excludedAfter`, `note`.
- Đơn do máy này gọi: `order.creatorSessionId === session.device.id`. Chỉ đơn này và đang `pending` mới hiện nút Hủy: KH07 `POST /guest/current/orders/{id}/cancel` `{ reason }`.
- Sửa đơn chờ (KH13, cần `If-Match`) để sau, không bắt buộc.
- Thiết kế: bộ 01-khach-hang, nhóm màn đơn đã gọi.

### 2. Hóa đơn — `(trong-ban)/hoa-don/` (đã làm 24/11, xem BillScreen.tsx)

- KH08 `GET /guest/current/bill` trả `{ status, guestInfo, items[{ description, amountVnd }], total, refunds, overpaymentPendingVnd }`. `amountVnd` là **tổng dòng**, không nhân số lượng. Định dạng tiền bằng `vnd()`.
- KH09 `GET /guest/current/payment-request` trả `null` khi chưa yêu cầu. KH10 `POST /guest/current/payment-requests` `{}` để gọi thanh toán; nhiều máy cùng bấm vẫn chỉ một yêu cầu.
- Web khách **không** hiện QR chuyển khoản. QR chỉ in trên phiếu của nhân viên.
- Thiết kế: `khach-hoa-don`.

### 3. Chat với quầy — `(trong-ban)/chat/` (đã làm 24/11, xem ChatScreen.tsx)

- KH14 `GET /guest/current/chat` trả `{ closed, messages[{ id, senderRole, text, sentAt }] }`. KH15 `POST /guest/current/chat` `{ text }` (1–500 ký tự), không cần Idempotency-Key.
- Khi mở màn, ghi `writeLocal(keys.chatRead(session.visit.id), new Date().toISOString())` để tắt chấm đỏ ở tab Chat.
- Khi `session.chatLastMessageAt` đổi thì gọi lại KH14.
- Thiết kế: `khach-chat`.

## Cài app quản lý (PWA)

- Trình duyệt chỉ cho cài khi trang mở bằng **https** hoặc **localhost**. Thử trên laptop: mở `http://localhost:3000/quan-ly` bằng Chrome / Edge → biểu tượng cài ở cuối thanh địa chỉ, hoặc vào **Cài app & tài khoản** bấm nút cài.
- Điện thoại mở qua `http://192.168…:3000` (cùng Wi-Fi) vẫn dùng được như web nhưng **không cài được**. Muốn cài trên điện thoại phải có tên miền https (Cloudflare Tunnel, xem mục dưới).
- iPhone (Safari) không có nút cài tự động: Chia sẻ → Thêm vào MH chính.
- Service worker (`public/quan-ly-sw.js`) chỉ xử lý mở trang trong `/quan-ly`: luôn lấy từ mạng, mất mạng thì hiện `offline.html`. Không lưu đệm API, nên báo cáo luôn là số mới. Sửa file này thì đổi tên `CACHE` (`sd-quan-ly-v2`…) để máy đã cài nhận bản mới.
- Đổi biểu tượng: sửa logo rồi xuất lại 4 file PNG trong `public/quan-ly/` (192, 512, maskable 512 với logo nằm trong 80% giữa, apple-touch 180).

## Đưa lên server

- `npm run build:frontend` rồi `npm run start -w @sushi/frontend` (cổng 3000). Đặt `BACKEND_URL` nếu backend không ở `127.0.0.1:4000`.
- Qua Cloudflare Tunnel nên đặt `/api/*` đi thẳng vào backend (cổng 4000), còn lại vào Next (cổng 3000). Như vậy backend nhận `CF-Connecting-IP` trực tiếp, đúng với `CLOUDFLARE_TRUSTED_PROXIES=127.0.0.1,::1`.
- `CORS_ORIGIN` của backend phải là tên miền thật (`https://...`). Production dùng cookie `Secure`, nên bắt buộc HTTPS.

## Đề xuất gửi đồng nghiệp (backend)

1. **KH02 khi phiên hết:** đang trả cùng một lỗi 401 cho "bàn đã thanh toán" và "máy bị thu hồi", nên frontend chỉ hiện được một màn chung. Nên trả mã riêng, ví dụ `VISIT_CLOSED` và `DEVICE_REVOKED`.
2. **SSE HT01:** chỉ gửi `state` (giống KH02). Nên thêm `order.updated` / `invoice.updated` như ui-catalog mô tả, để trang Đơn và Hóa đơn không phải tải lại định kỳ.
3. **Thực đơn nhập từ Excel:** mô tả món có dòng nội bộ "Mã nguồn thực đơn: MN-…". Frontend đang tự ẩn dòng này, nhưng nên bỏ khỏi dữ liệu.
4. **Bill:** dòng vé ghi "Vé 1 (adult)" (tiếng Anh). Nên ghi "người lớn" / "trẻ em".
5. **Tên trường lẫn tiếng Việt:** KH11 và NV26 trả `tiepNhanLuc`, `nguoiTiepNhanId`, `nguoiHoanTatId` lẫn với tên tiếng Anh (thiếu trong `row-names.ts`). Frontend đang đọc cả `acceptedAt` lẫn `tiepNhanLuc`.
6. **Chat:** tin nhắn KH14 chỉ có `senderName`, không có mã máy gửi, nên frontend đoán "tin của mình" theo tên (2 khách trùng tên sẽ lẫn). Nên trả thêm `senderSessionId`.
7. **Duyệt đơn cần máy in:** NV duyệt đơn báo "Cần cấu hình máy in" nếu chưa có máy in; máy in chỉ tạo được qua API cũ `POST /manager/printers` (Bearer). Nên có API UI cho quản lý và cho seed tạo máy in giả lập.
8. **Cập nhật thư viện:** `npm audit` báo multer, sharp và zod có lỗ hổng mức cao. Multer có bản vá cùng major; sharp 0.35 và zod 4 là bản major mới, cần thử kỹ trước khi nâng.
9. **Kiểm tra mạng quán khi đi qua Next:** frontend chuyển `/api/*` sang backend, nên backend thấy IP của máy chạy Next (thường là 127.0.0.1) và luôn coi là "mạng quán". Khi chạy thật phải để `/api/*` đi thẳng vào backend (như mục Đưa lên server), hoặc đặt `TRUSTED_PROXIES` cho Next và chuyển tiếp IP thật. Nếu không, giới hạn `STAFF_NETWORKS` không có tác dụng.
10. **Đơn và bàn:** NV17/NV18 trả `visitId` nhưng không có mã bàn, nên frontend chỉ biết bàn của lượt còn mở (đơn của lượt đã đóng hiện "—"). Nên trả thêm `tableCode`. Đơn cũng chưa có mã ngắn để đọc (thiết kế ghi "OD-024").
11. **Lịch sử sửa lượng giao:** NV18 chỉ trả `effectiveQuantity` của mỗi lần giao, chưa trả chuỗi sửa (trước/sau/lý do/người/giờ) dù database có lưu. Nên trả kèm để màn chi tiết đơn hiện được.
12. **Khách rời theo số lượng:** NV06 với `{adultCount, childCount}` tự chọn vé số nhỏ nhất, có thể chọn nhầm vé đã có phí nâng/gia hạn khác. Frontend luôn gửi `{ticketIds}` theo vé nhân viên chọn. NV04 cũng chưa trả lịch sử sửa số khách (`hieu_chinh_so_khach`) để hiện trên màn.
13. **Thu tiền:** NV38 không cho giảm số thực nhận xuống dưới số đã áp vào bill, nên chỉ sửa tăng được (đếm thiếu); muốn giảm phải dùng hoàn tiền. NV31 chưa trả danh sách hoàn tiền (KH08 thì có) để màn bill nhân viên hiện lịch sử hoàn.
14. **Máy in:** chưa có chương trình in (print agent) nên mọi phiếu nằm "Chờ in" mãi; NV41 cũng không trả mã bàn / mã bill của phiếu để dễ tìm.
15. **Tài khoản nhận tiền:** QL26 sửa tài khoản cùng ngân hàng + số (ON CONFLICT) giữ nguyên `createdAt`, nên không biết lần sửa gần nhất; nên thêm `updatedAt`. Ảnh QR lấy từ `img.vietqr.io` nên máy in/xem phiếu cần Internet.
16. **Bàn:** chưa có API thêm / đổi tên / ngừng dùng bàn (QL32 chỉ đọc) nên quản lý chưa tự thêm bàn được. Link QR (QL31) lấy từ `PUBLIC_WEB_URL`: để `localhost` thì điện thoại quét không mở được.
17. **Tài khoản nhân viên:** QL29 không trả ETag mới (phải đọc lại danh sách), QL27 không trả `disabledAt`; tạo trùng tên đăng nhập trả 409 `DATABASE_CONFLICT` chung chung, nên có mã riêng. Nhân viên chưa tự đổi được mật khẩu.
18. **Thực đơn:** QL12/QL13 trả nhóm không kèm ETag, QL17/18/19 trả món không có `imageUrl` (phải đọc lại QL16). Mô tả món mẫu còn dòng "Mã nguồn thực đơn: MN-…" (xem mục 3). Chưa xóa hẳn được nhóm trống; chỉ lưu trữ.
19. **Chính sách:** chưa có API xóa bản nháp; QL23 chỉ trả `{id, updated}` (phải đọc lại QL21 lấy ETag); tạo nháp bằng `basePolicyId` làm mất `versionCode` tự đặt (frontend gửi trọn cấu hình kèm mã dễ đọc `CS-yyyyMMdd-HHmmss`). Đổi `childPayPercent` mà không gửi `rates` sẽ báo "Tỷ lệ giá trẻ em sai".
20. **Bill:** QL07 không trả mã bàn / số đã thu / phương thức nên danh sách chưa lọc được theo bàn hay theo tiền mặt / chuyển khoản; QL08 không trả mã giao dịch ngân hàng của khoản thu; QL09 trả `diningTableId` thay vì mã bàn và người thao tác chỉ có id (frontend tra tên qua QL27, quản lý không có trong danh sách đó).
21. **Báo cáo:** QL02 chỉ trả doanh thu thuần, không tách "bill thu đủ" và "hoàn giảm giá", nên màn Doanh thu phải cộng QL03 (tối đa 3.000 giao dịch một kỳ). QL03 chưa có tổng theo phương thức (frontend tự cộng). QL05 trả `diningTableId` thay vì mã bàn. QL06 chỉ có `dishNameSnapshot`, không có id món, nên đổi tên món thì báo cáo tách thành hai dòng.
