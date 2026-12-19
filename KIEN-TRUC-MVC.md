# Kiến trúc MVC của Sushi Dawn

Cả backend và frontend đều sắp xếp theo cùng một mô hình **Model – View – Controller**, cùng tên thư mục `models/`, `views/`, `controllers/`. Công nghệ giữ nguyên: Express + TypeScript cho backend, Next.js + React cho frontend. Đường dẫn API, dữ liệu gửi / nhận, CSDL và giao diện không đổi; chỉ đổi chỗ đặt mã và cách các phần gọi nhau.

| Lớp | Việc của lớp | Không được làm |
|---|---|---|
| **Model** | Dữ liệu và quy tắc nghiệp vụ: đọc / ghi CSDL (backend), gọi API (frontend), tính tiền, kiểm tra trạng thái | Không biết gì về HTTP request / response hay giao diện |
| **View** | Trình bày kết quả: JSON / tệp / SSE / lỗi (backend), JSX + CSS (frontend) | Không truy vấn CSDL, không gọi API |
| **Controller** | Nhận yêu cầu, gọi Model, chọn View để trả kết quả | Không viết SQL, không tự ghép đường dẫn API |

Hai phía đối xứng nhau:

| | Backend (`apps/backend/src`) | Frontend (`apps/frontend`) |
|---|---|---|
| Model | `models/*.model.ts`: SQL + nghiệp vụ, mỗi tệp một nhóm dữ liệu | `models/*.model.ts`: mỗi hàm một API backend; `models/types/` kiểu dữ liệu |
| Controller | `controllers/<khu>/*.controller.ts`: mỗi hàm một mã API | `controllers/<khu>/use-*.ts`: hook giữ trạng thái màn hình, Provider giữ phiên |
| View | `views/*.view.ts`: JSON, tệp, SSE, lỗi | `views/<khu>/<màn>/`: component JSX + CSS module |
| Chọn đường | `routes/` (mã API → controller) | `app/` (đường dẫn Next.js → màn hình trong `views/`) |
| Nhóm dữ liệu | `table`, `visit`, `order`, `menu`, `invoice` / `payment`, `chat`, `print`, `report`, `policy`, `account`, `bank-account`... | `table`, `visit`, `order`, `menu`, `bill`, `chat`, `print`, `report`, `policy`, `employee`, `bank-account`... |
| Khu | `guest`, `staff/`, `manager/`, `auth`, `public`, `print-agent` | `guest/`, `staff/`, `manager/`, `shared/` |

## Backend (`apps/backend/src`)

```
server.ts, app.ts     khởi động; ghép middlewares → routes → 404 → bắt lỗi
config/               env.ts (biến môi trường), ui-catalog.json (114 API giao diện), legacy-catalog.ts (API cũ)
routes/               ROUTES: đường dẫn → middleware → controller
  index.ts               gắn tài liệu OpenAPI, API giao diện, API cũ (theo thứ tự này)
  ui.routes.ts           bảng HANDLERS: mỗi mã API (KH01, NV32, QL18…) → một hàm controller
  legacy.routes.ts       mỗi dòng legacy-catalog → legacy.controller
middlewares/          kiểm tra trước khi vào controller
  http.ts                helmet, CORS, X-Request-Id, giới hạn tốc độ, đọc JSON
  ui-request.ts          cookie phiên, quyền, CSRF, Origin, Idempotency-Key, tham số, tệp → ngữ cảnh res.locals.ctx
  legacy-request.ts      Bearer token, schema, Idempotency-Key → ngữ cảnh cho API cũ
  auth.ts, upload.ts, error.ts, guest-rate-limit.ts, cloudflare-ip.ts
controllers/          CONTROLLER: mỗi tệp một nhóm màn hình, mỗi hàm một API
  ui.controller.ts       respond(): chạy hàm controller rồi chọn View JSON
  auth, guest, chat, event (SSE), public, print-agent, legacy, docs
  staff/   table, order, request, bill, print
  manager/ report, invoice, menu, policy, bank, employee, table
models/               MODEL: chỉ lớp này chạy SQL
  db.ts, row-names.ts    kết nối 3 CSDL (management / operations / finance), transaction, tên cột tiếng Việt
  shared/context.ts      ngữ cảnh một yêu cầu, biên nhận chống ghi trùng, khóa lượt, phân trang
  shared/run.ts          bảng "tên thao tác → hàm Model" cho API cũ
  table, visit, ticket, device, order, request, chat, menu, invoice, payment, paper,
  print, report, policy, account, bank-account, customer, file-storage, receipt .model.ts
views/                VIEW: json.view.ts (renderUi / renderLegacy / renderJson), file.view.ts (ảnh),
                      sse.view.ts (luồng sự kiện), error.view.ts (lỗi)
utils/, validators/   tiện ích (tiền, mã hóa, cookie, chữ ký, ETag, ảnh, VietQR, OpenAPI), schema zod
```

Ví dụ: nhân viên bấm **Chốt bill** → `POST /api/v1/staff/visits/{visitId}/checkout` (NV32)

```
middlewares/http.ts                      CORS, giới hạn tốc độ, đọc JSON
routes/ui.routes.ts                      tìm mã NV32 → StaffBillController.checkout
  middlewares/ui-request.ts              cookie sd_staff hợp lệ? đúng mạng quán? CSRF? Idempotency-Key?
  controllers/ui.controller.ts           respond() chạy hàm controller với ngữ cảnh
    controllers/staff/bill.controller.ts checkout(x) → InvoiceModel.checkoutFromStaff(x)
      models/invoice.model.ts            khóa lượt (operations) → tính bill → ghi hoa_don (finance) → biên nhận
  views/json.view.ts                     renderUi(res, 200, kết quả) → { data, meta }
(lỗi ở bất kỳ bước nào → middlewares/error.ts → views/error.view.ts → application/problem+json)
```

Chi tiết: `apps/backend/docs/ARCHITECTURE.md` (quy tắc từng lớp, transaction, thêm API), `docs/FILES.md` (bản đồ tệp), `docs/DOC-TUNG-FILE.md` (giải thích từng tệp). Mỗi tệp trong `src/` có ghi chú ở đầu dạng `LỚP · vai trò`.

## Frontend (`apps/frontend`)

```
models/        MODEL: mỗi hàm một API backend (auth, table, visit, order, bill, menu… .model.ts), kiểu dữ liệu (types/)
controllers/   CONTROLLER: hook useXxx giữ trạng thái màn hình, gọi Model, xử lý bấm nút; Provider giữ phiên
views/         VIEW: component JSX + CSS module, chỉ vẽ và gọi lại hàm của controller
app/           đường dẫn Next.js: page.tsx / layout.tsx chỉ hiển thị màn hình trong views/
```

Ví dụ cùng thao tác **Chốt bill** phía trình duyệt:

```
views/staff/bill/BillScreen.tsx          CheckoutPanel: nút "Chốt bill" → checkout()
controllers/staff/use-bill.ts            useCheckoutPanel(): run('checkout', BillModel.checkout(visitId, {}))
models/bill.model.ts                     checkout(visitId, body) → { method: 'POST', path: '/staff/visits/{id}/checkout', body }
controllers/staff/use-command.ts         gửi bằng api() + Idempotency-Key (bấm lại sau lỗi mạng không chốt hai lần)
models/api.ts                            fetch('/api/v1/...') → backend ở trên
```

Chi tiết từng thư mục và quy ước: `apps/frontend/README.md`, mục "Cấu trúc (MVC)".

## Kiểm tra tự động

```powershell
npm run check:mvc     # kiểm luật MVC cả hai phía
npm test              # 54 test backend (gồm 3 test kiến trúc)
npm run typecheck
```

- Backend `tests/architecture.test.ts`: câu SQL / lệnh gọi CSDL chỉ được nằm trong `models/`; các lớp chỉ import đúng chiều (Model không biết Express / Controller / View; View không gọi Model; Routes không gọi Model / View; Controller không import Routes / Middlewares); tên tệp đúng quy ước `.model.ts`, `.controller.ts`, `.view.ts`, `.routes.ts`.
- Frontend `scripts/check-mvc.mjs`: `app/` chỉ có `page.tsx` / `layout.tsx`; Model không import React / views / controllers; View không gọi API (`models/api`, `fetch-all`, `*.model`, `fetch`).

## Tệp cũ nằm ở đâu bây giờ

Backend (so với bản tách service / repository trước đó):

| Bản trước | Bản MVC |
|---|---|
| `services/*.ts` + `repositories/*.repository.ts` (nghiệp vụ và SQL tách hai lớp) | gộp vào `models/*.model.ts` theo nhóm dữ liệu (bàn, lượt, đơn, bill, thu tiền…) |
| `models/account.ts`, `visit.ts`, `order.ts`, `invoice.ts`, `context.ts`, `database.ts`, `endpoint.ts` (chỉ khai báo kiểu) | kiểu nằm cùng Model: `models/*.model.ts`, `models/shared/context.ts`, `models/db.ts`, `config/legacy-catalog.ts`, `middlewares/ui-request.ts` |
| `services/legacy.ts` | `models/shared/run.ts` |
| `services/authentication.ts`, `authorization.ts` | `middlewares/auth.ts` + `models/account.model.ts`, `device.model.ts`, `print.model.ts`; `models/shared/context.ts` |
| `controllers/ui.controller.ts` (một hàm lớn chọn theo mã API) | `routes/ui.routes.ts` (bảng HANDLERS) + `middlewares/ui-request.ts` + `controllers/<khu>/*.controller.ts` + `controllers/ui.controller.ts` (respond) |
| `controllers/events.controller.ts`, `media.controller.ts` | `controllers/event.controller.ts`, `public.controller.ts` (menuImage) |
| `routes/ui-v1.ts`, `routes/legacy.ts`, `routes/catalog.ts` | `routes/ui.routes.ts`, `routes/legacy.routes.ts` + `middlewares/legacy-request.ts`, `config/legacy-catalog.ts` |
| `middlewares/session-cookie.ts`, `multipart.ts` | `utils/cookie.ts`, `middlewares/upload.ts` |
| `views/json.ts` | `views/json.view.ts` + `file.view.ts`, `sse.view.ts`, `error.view.ts` |
| `utils/serialization.ts` | `utils/case.ts` |

Frontend:

| Bản cũ | Bản MVC |
|---|---|
| `lib/api.ts`, `errors.ts`, `fetch-all.ts`, `uuid.ts`, `local.ts`, `banks.ts`, `password.ts` | `models/` (cùng tên) |
| `lib/guest-types.ts`, `staff-types.ts`, `manager-types.ts` | `models/types/guest.ts`, `staff.ts`, `manager.ts` |
| `lib/format.ts`, `lib/bill.ts` | `views/shared/format.ts`, `views/shared/bill-format.ts` |
| `components/` | `views/shared/` |
| `app/**/XxxScreen.tsx` (vừa gọi API, vừa giữ trạng thái, vừa vẽ) | `views/<khu>/<màn>/XxxScreen.tsx` (vẽ) + `controllers/<khu>/use-xxx.ts` (trạng thái, sự kiện) + `models/*.model.ts` (gọi API) |
| `XxxProvider.tsx`, `use-command.ts` | `controllers/<khu>/` |
| `app/nhan-vien/(lam-viec)/table-status.ts` | `views/staff/shared/table-status.ts` (chữ / màu trạng thái bàn) |

## Sửa lỗi kèm theo (frontend)

- Khách gõ **ghi chú cho bếp** trong giỏ món chỉ được 1 chữ (ô nhập bị kéo focus sau mỗi phím). Nay gõ bình thường. Khung xác nhận yêu cầu thanh toán có cùng lỗi, đã sửa cùng cách (`controllers/guest/use-menu.ts`, `use-bill.ts`).
- Hết hạn gọi món nhưng nút **Thêm / Gọi món** vẫn hiện tới khi máy chủ báo lại. Nay khóa ngay khi đồng hồ về 0 (`canOrder = session.canOrder && left > 0`).

## Cách thêm một API mới

1. Backend: khai báo trong `config/ui-catalog.json` → viết hàm (nghiệp vụ + SQL) trong `models/<nhóm>.model.ts` → hàm controller trong `controllers/...` → thêm mã API vào `HANDLERS` (`routes/ui.routes.ts`).
2. Frontend: thêm hàm vào `models/<nhóm>.model.ts` → gọi từ hook trong `controllers/...` → hiển thị ở `views/...`.
3. Chạy `npm run check:mvc` và `npm test`.
