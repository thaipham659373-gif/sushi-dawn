> **Ghi chú đọc file:** Tài liệu API legacy được sinh từ config/legacy-catalog.ts và schema. Tra endpoint → xem quyền, đầu vào/đầu ra → mở hàm Model tương ứng; khi cần cập nhật tài liệu dùng scripts/docs.ts.

# Tài liệu từng API Sushi Dawn

Database vật lý đã chuyển sang tiếng Việt không dấu; JSON API và tên miền nghiệp vụ trong mô tả giữ tương thích. Xem [DATABASE-VI.md](DATABASE-VI.md) và [DATABASE-NAMES.md](DATABASE-NAMES.md).

Được sinh từ catalog đang dùng để đăng ký route. Tiền bigint truyền dạng chuỗi, thời gian ISO 8601. Tiền tố chung là `/api/v1`. Bearer token có ba loại: account, device, agent; không dùng thay thế nhau. manager và staff tách quyền. Không truyền UUID tài khoản để giả làm người đăng nhập.

GET hỗ trợ limit (mặc định 50, tối đa 200), offset (mặc định 0); endpoint đơn tài nguyên có thể bỏ qua phân trang. Tất cả response JSON dùng {data,requestId}, lỗi dùng {error:{code,message,details?},requestId}; ảnh chứng từ trả binary. Chỉ gửi các trường schema cho phép, trường lạ bị từ chối.

Thao tác ghi yêu cầu Idempotency-Key UUID mới cho mỗi hành động; retry cùng hành động dùng lại key và nội dung. Ngoại lệ login/logout/dispatch không yêu cầu key. Receipt được mã hóa AES-256-GCM để không lưu token/mật khẩu/chứng từ thô trong biên nhận. Chưa có tác vụ tự xóa receipt: không đổi khóa mã hóa tùy tiện khi còn cần retry dữ liệu cũ.

HTTP 400 sai dữ liệu; 401 thiếu/hỏng/hết phiên; 403 sai vai trò, sai lượt hoặc sai mạng; 404 không có tài nguyên; 409 sai trạng thái hoặc key bị dùng khác nội dung; 429 quá giới hạn; 503 readiness lỗi database. POST tạo account/group/dish/policy/table/visit/order/bank/printer/agent trả 201; các thao tác khác trả 200.

## Danh mục

| Method | Đường dẫn | Quyền | Mục đích |
|---|---|---|---|
| GET | `/health/live` | public | Kiểm tra tiến trình |
| GET | `/health/ready` | internal | Kiểm tra ba database |
| POST | `/auth/login` | public | Đăng nhập |
| GET | `/auth/me` | account | Tài khoản hiện tại |
| POST | `/auth/logout` | account | Đăng xuất |
| GET | `/manager/accounts` | manager | Danh sách tài khoản |
| POST | `/manager/accounts` | manager | Tạo tài khoản |
| PATCH | `/manager/accounts/:accountId/status` | manager | Khóa/mở tài khoản |
| PUT | `/manager/accounts/:accountId/password` | manager | Đặt lại mật khẩu |
| GET | `/manager/menu/groups` | manager | Danh sách nhóm món |
| POST | `/manager/menu/groups` | manager | Tạo nhóm món |
| PUT | `/manager/menu/groups/:groupId` | manager | Cập nhật nhóm món |
| GET | `/manager/menu/dishes` | manager | Danh sách món quản trị |
| POST | `/manager/menu/dishes` | manager | Thêm món |
| PUT | `/manager/menu/dishes/:dishId` | manager | Sửa/ngừng món |
| PATCH | `/staff/menu/dishes/:dishId/availability` | staff | Bật/tắt còn món |
| GET | `/manager/policies` | manager | Danh sách chính sách |
| POST | `/manager/policies` | manager | Tạo chính sách giá |
| POST | `/manager/policies/:policyId/publish` | manager | Công bố chính sách |
| GET | `/staff/tables` | staff | Danh sách bàn vận hành |
| POST | `/manager/tables` | manager | Tạo bàn |
| PATCH | `/manager/tables/:tableId/status` | manager | Ngừng/mở danh mục bàn |
| POST | `/staff/tables/:tableId/visits` | staff | Mở lượt và tạo vé |
| GET | `/staff/visits` | staff | Danh sách lượt |
| GET | `/staff/visits/:visitId` | staff | Chi tiết lượt |
| GET | `/staff/visits/:visitId/tickets` | staff | Vé trong lượt |
| POST | `/staff/visits/:visitId/guests` | staff | Thêm khách |
| POST | `/staff/visits/:visitId/departures` | staff | Ghi khách rời |
| PATCH | `/staff/visits/:visitId/tickets/:ticketId` | staff | Sửa nhóm tuổi nhập nhầm |
| POST | `/staff/visits/:visitId/extensions` | staff | Gia hạn 30/60 phút |
| POST | `/staff/visits/:visitId/upgrade` | staff | Nâng 60 lên 90 phút |
| GET | `/staff/visits/:visitId/devices` | staff | Danh sách máy được cấp |
| POST | `/staff/devices/:deviceId/revoke` | staff | Thu hồi máy |
| GET | `/guest/visits/:visitId` | device | Khách xem lượt |
| GET | `/guest/menu` | device | Thực đơn khách |
| GET | `/guest/visits/:visitId/orders` | device | Lịch sử đơn chung của bàn |
| GET | `/staff/visits/:visitId/orders` | staff | Đơn của lượt cho nhân viên |
| POST | `/guest/visits/:visitId/orders` | device | Gửi đơn |
| POST | `/guest/orders/:orderId/cancel` | device | Hủy đơn chưa duyệt |
| POST | `/staff/orders/:orderId/approve` | staff | Duyệt hoặc từ chối đơn |
| POST | `/staff/order-items/:itemId/deliveries` | staff | Ghi một lần giao |
| POST | `/staff/order-items/:itemId/exclusions` | staff | Loại phần chưa giao |
| POST | `/staff/deliveries/:deliveryId/corrections` | staff | Sửa số phần giao nhầm |
| POST | `/guest/visits/:visitId/payment-requests` | device | Yêu cầu thanh toán |
| GET | `/staff/visits/:visitId/payment-requests` | staff | Xem yêu cầu thanh toán |
| GET | `/staff/visits/:visitId/history` | staff | Xem lịch sử lượt |
| GET | `/guest/visits/:visitId/bill` | device | Khách xem bill |
| GET | `/staff/visits/:visitId/bill` | staff | Nhân viên xem bill |
| GET | `/manager/bank-accounts` | manager | Tài khoản nhận tiền |
| POST | `/manager/bank-accounts` | manager | Thêm tài khoản nhận |
| POST | `/staff/visits/:visitId/checkout` | staff | Chốt bill |
| POST | `/staff/invoices/:invoiceId/cancel-checkout` | staff | Hủy chốt chưa thu |
| POST | `/staff/invoices/:invoiceId/payments` | staff | Xác nhận tiền đã nhận |
| POST | `/staff/payments/:paymentId/refunds` | staff | Ghi nhận tiền thực hoàn |
| POST | `/staff/payments/:paymentId/corrections` | staff | Sửa số tiền đã ghi nhận nhầm |
| POST | `/staff/visits/:visitId/tickets/:ticketId/invalidate` | staff | Vô hiệu vé nhập dư |
| POST | `/staff/visits/:visitId/payment-requests/:requestId/handle` | staff | Tiếp nhận yêu cầu thanh toán |
| POST | `/staff/invoices/:invoiceId/provisional-print` | staff | Đặt in tạm tính |
| POST | `/staff/invoices/:invoiceId/paid-print` | staff | Đặt in bill đã thanh toán |
| POST | `/staff/visits/:visitId/close` | staff | Đóng lượt |
| GET | `/manager/invoices` | manager | Danh sách bill để đối chiếu |
| GET | `/internal/invoices/:invoiceId/attachments` | internal | Danh sách chứng từ |
| GET | `/internal/attachments/:attachmentId/content` | internal | Đọc ảnh chứng từ |
| GET | `/staff/printers` | staff | Danh sách máy in |
| POST | `/manager/printers` | manager | Tạo máy in giả lập |
| POST | `/manager/print-agents` | manager | Cấp credential agent |
| POST | `/manager/print-agents/:agentId/revoke` | manager | Thu hồi agent |
| GET | `/staff/print-jobs` | staff | Theo dõi phiếu in |
| POST | `/staff/print-outbox/dispatch` | staff | Chuyển outbox sang hàng đợi |
| POST | `/staff/print-jobs/:jobId/reprint` | staff | Yêu cầu in lại |
| POST | `/print-agent/jobs/claim` | agent | Agent nhận việc |
| POST | `/print-agent/jobs/:jobId/sending` | agent | Agent báo sắp gửi |
| POST | `/print-agent/jobs/:jobId/result` | agent | Agent báo kết quả |
| GET | `/manager/reports/revenue` | manager | Doanh thu và dòng tiền |
| GET | `/manager/reports/visits` | manager | Khách và thời gian bàn |
| GET | `/manager/reports/wait-times` | manager | Thời gian chờ phần thực giao |

## GET /api/v1/health/live

**Kiểm tra tiến trình.** Trả trạng thái sống của API, không kiểm tra database và không lộ cấu hình.

Quyền: `public`. Xử lý tại [src/controllers/legacy.controller.ts](../src/controllers/legacy.controller.ts), action `live`; đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data={status:"ok"}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/health/ready

**Kiểm tra ba database.** Gửi SELECT 1 riêng đến management, operations và finance; lỗi trả 503.

Quyền: `internal`. Xử lý tại [src/controllers/legacy.controller.ts](../src/controllers/legacy.controller.ts), action `ready`; đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data={status:"ready"}; lỗi database trả 503.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/auth/login

**Đăng nhập.** Đối chiếu mật khẩu scrypt; nhân viên phải ở mạng được cấu hình. Token trả một lần, hash nằm trong account_sessions.

Quyền: `public`. Xử lý tại [src/models/account.model.ts](../src/models/account.model.ts), hàm `AccountModel.login` (action `login`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `login`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `username` | string | Có | Tên đăng nhập, chuẩn hóa chữ thường. |
| `password` | string | Có | Mật khẩu; không ghi vào log hoặc gửi lại response. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "username": {
      "type": "string",
      "minLength": 3,
      "maxLength": 80
    },
    "password": {
      "type": "string",
      "minLength": 1,
      "maxLength": 256
    }
  },
  "required": [
    "username",
    "password"
  ]
}
```

Kết quả thành công: data={token,expiresInSeconds,account:{id,displayName,role}}. Token chỉ trả cho người đăng nhập.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/auth/me

**Tài khoản hiện tại.** Lấy danh tính từ Bearer token đã xác minh, không tin x-staff-id.

Quyền: `account`. Xử lý tại [src/models/account.model.ts](../src/models/account.model.ts), hàm `AccountModel.me` (action `me`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data={id,username,display_name,role}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/auth/logout

**Đăng xuất.** Thu hồi phiên hiện tại; token không dùng được cho lần gọi tiếp theo.

Quyền: `account`. Xử lý tại [src/models/account.model.ts](../src/models/account.model.ts), hàm `AccountModel.logout` (action `logout`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {},
  "required": []
}
```

Kết quả thành công: data={loggedOut:true}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/manager/accounts

**Danh sách tài khoản.** Không trả password_hash hoặc token_hash; hỗ trợ limit/offset.

Quyền: `manager`. Xử lý tại [src/models/account.model.ts](../src/models/account.model.ts), hàm `AccountModel.list` (action `accounts`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng {id,username,display_name,role,active,created_at}, không có password_hash.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/accounts

**Tạo tài khoản.** Tên đăng nhập chuẩn hóa, mật khẩu tối thiểu 12 ký tự, vai trò staff hoặc manager.

Quyền: `manager`. Xử lý tại [src/models/account.model.ts](../src/models/account.model.ts), hàm `AccountModel.create` (action `createAccount`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `account`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `username` | string | Có | Tên đăng nhập, chuẩn hóa chữ thường. |
| `displayName` | string | Có | Tên hiển thị của tài khoản. |
| `password` | string | Có | Mật khẩu; không ghi vào log hoặc gửi lại response. |
| `role` | string | Có | staff vận hành quán; manager cấu hình và báo cáo, không kế thừa staff. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "username": {
      "type": "string",
      "pattern": "^[a-z0-9_.-]{3,80}$"
    },
    "displayName": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "password": {
      "type": "string",
      "minLength": 12,
      "maxLength": 256
    },
    "role": {
      "type": "string",
      "enum": [
        "staff",
        "manager"
      ]
    }
  },
  "required": [
    "username",
    "displayName",
    "password",
    "role"
  ]
}
```

Kết quả thành công: data={id,username,display_name,role,active}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## PATCH /api/v1/manager/accounts/:accountId/status

**Khóa/mở tài khoản.** Thu hồi phiên cũ; ngăn tự khóa và ngăn khóa quản lý hoạt động cuối cùng.

Quyền: `manager`. Xử lý tại [src/models/account.model.ts](../src/models/account.model.ts), hàm `AccountModel.setActive` (action `accountStatus`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `accountStatus`.

Tham số đường dẫn: `accountId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `active` | boolean | Có | Cho phép sử dụng; false giữ dữ liệu lịch sử thay vì xóa. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "active": {
      "type": "boolean"
    }
  },
  "required": [
    "active"
  ]
}
```

Kết quả thành công: data={id,updated:true}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## PUT /api/v1/manager/accounts/:accountId/password

**Đặt lại mật khẩu.** Hash bằng scrypt và thu hồi toàn bộ phiên cũ của tài khoản đích.

Quyền: `manager`. Xử lý tại [src/models/account.model.ts](../src/models/account.model.ts), hàm `AccountModel.resetPassword` (action `password`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `password`.

Tham số đường dẫn: `accountId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `password` | string | Có | Mật khẩu; không ghi vào log hoặc gửi lại response. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "password": {
      "type": "string",
      "minLength": 12,
      "maxLength": 256
    }
  },
  "required": [
    "password"
  ]
}
```

Kết quả thành công: data={id,updated:true}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/manager/menu/groups

**Danh sách nhóm món.** Bao gồm nhóm đã ngừng để quản lý, hỗ trợ phân trang.

Quyền: `manager`. Xử lý tại [src/models/menu.model.ts](../src/models/menu.model.ts), hàm `MenuModel.listGroups` (action `groups`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng dòng danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/menu/groups

**Tạo nhóm món.** Lưu tên, thứ tự và trạng thái hoạt động; SQL ngăn trùng tên nhóm đang hoạt động.

Quyền: `manager`. Xử lý tại [src/models/menu.model.ts](../src/models/menu.model.ts), hàm `MenuModel.createGroup` (action `createGroup`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `group`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `name` | string | Có | Tên hiển thị, không được rỗng. |
| `sortOrder` | integer | Không / mặc định | Thứ tự tăng dần trong danh sách. |
| `active` | boolean | Không / mặc định | Cho phép sử dụng; false giữ dữ liệu lịch sử thay vì xóa. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "sortOrder": {
      "type": "integer",
      "minimum": 0,
      "default": 0
    },
    "active": {
      "type": "boolean",
      "default": true
    }
  },
  "required": [
    "name"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## PUT /api/v1/manager/menu/groups/:groupId

**Cập nhật nhóm món.** Dùng active=false để ngừng nhóm, không xóa lịch sử đơn. PUT gửi toàn bộ trường trong schema.

Quyền: `manager`. Xử lý tại [src/models/menu.model.ts](../src/models/menu.model.ts), hàm `MenuModel.updateGroup` (action `updateGroup`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `group`.

Tham số đường dẫn: `groupId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `name` | string | Có | Tên hiển thị, không được rỗng. |
| `sortOrder` | integer | Không / mặc định | Thứ tự tăng dần trong danh sách. |
| `active` | boolean | Không / mặc định | Cho phép sử dụng; false giữ dữ liệu lịch sử thay vì xóa. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "sortOrder": {
      "type": "integer",
      "minimum": 0,
      "default": 0
    },
    "active": {
      "type": "boolean",
      "default": true
    }
  },
  "required": [
    "name"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/manager/menu/dishes

**Danh sách món quản trị.** Bao gồm món đã ngừng và phiên bản nội dung.

Quyền: `manager`. Xử lý tại [src/models/menu.model.ts](../src/models/menu.model.ts), hàm `MenuModel.listDishes` (action `dishes`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng dòng danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/menu/dishes

**Thêm món.** Ảnh tùy chọn; portionSpec bắt buộc, đơn vị luôn là phần; xác minh nhóm tồn tại.

Quyền: `manager`. Xử lý tại [src/models/menu.model.ts](../src/models/menu.model.ts), hàm `MenuModel.createDish` (action `createDish`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `dish`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `groupId` | string | Có | UUID nhóm món đang hoạt động trong management. |
| `name` | string | Có | Tên hiển thị, không được rỗng. |
| `description` | union | Không / mặc định | Mô tả hiển thị, có thể null theo schema. |
| `portionSpec` | string | Có | Quy cách một phần; tên và quy cách được chụp khi gửi đơn. |
| `imageStorageKey` | union | Không / mặc định | Khóa ảnh tùy chọn; null để bỏ metadata ảnh. Không phải upload file. |
| `sortOrder` | integer | Không / mặc định | Thứ tự tăng dần trong danh sách. |
| `active` | boolean | Không / mặc định | Cho phép sử dụng; false giữ dữ liệu lịch sử thay vì xóa. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "groupId": {
      "type": "string",
      "format": "uuid"
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "description": {
      "anyOf": [
        {
          "type": "string",
          "maxLength": 2000
        },
        {
          "type": "null"
        }
      ],
      "default": null
    },
    "portionSpec": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "imageStorageKey": {
      "anyOf": [
        {
          "type": "string",
          "minLength": 1,
          "maxLength": 500
        },
        {
          "type": "null"
        }
      ],
      "default": null
    },
    "sortOrder": {
      "type": "integer",
      "minimum": 0,
      "default": 0
    },
    "active": {
      "type": "boolean",
      "default": true
    }
  },
  "required": [
    "groupId",
    "name",
    "portionSpec"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## PUT /api/v1/manager/menu/dishes/:dishId

**Sửa/ngừng món.** Tăng content_version; đơn cũ giữ snapshot. imageStorageKey=null để gỡ ảnh metadata; chưa tải ảnh món qua endpoint này.

Quyền: `manager`. Xử lý tại [src/models/menu.model.ts](../src/models/menu.model.ts), hàm `MenuModel.updateDish` (action `updateDish`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `dish`.

Tham số đường dẫn: `dishId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `groupId` | string | Có | UUID nhóm món đang hoạt động trong management. |
| `name` | string | Có | Tên hiển thị, không được rỗng. |
| `description` | union | Không / mặc định | Mô tả hiển thị, có thể null theo schema. |
| `portionSpec` | string | Có | Quy cách một phần; tên và quy cách được chụp khi gửi đơn. |
| `imageStorageKey` | union | Không / mặc định | Khóa ảnh tùy chọn; null để bỏ metadata ảnh. Không phải upload file. |
| `sortOrder` | integer | Không / mặc định | Thứ tự tăng dần trong danh sách. |
| `active` | boolean | Không / mặc định | Cho phép sử dụng; false giữ dữ liệu lịch sử thay vì xóa. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "groupId": {
      "type": "string",
      "format": "uuid"
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "description": {
      "anyOf": [
        {
          "type": "string",
          "maxLength": 2000
        },
        {
          "type": "null"
        }
      ],
      "default": null
    },
    "portionSpec": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "imageStorageKey": {
      "anyOf": [
        {
          "type": "string",
          "minLength": 1,
          "maxLength": 500
        },
        {
          "type": "null"
        }
      ],
      "default": null
    },
    "sortOrder": {
      "type": "integer",
      "minimum": 0,
      "default": 0
    },
    "active": {
      "type": "boolean",
      "default": true
    }
  },
  "required": [
    "groupId",
    "name",
    "portionSpec"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## PATCH /api/v1/staff/menu/dishes/:dishId/availability

**Bật/tắt còn món.** available=false vẫn hiện món trên menu nhưng cấm gọi; quyền riêng nhân viên.

Quyền: `staff`. Xử lý tại [src/models/menu.model.ts](../src/models/menu.model.ts), hàm `MenuModel.setAvailability` (action `availability`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `availability`.

Tham số đường dẫn: `dishId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `available` | boolean | Có | Còn/hết tạm thời, khác trạng thái ngừng bán. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "available": {
      "type": "boolean"
    }
  },
  "required": [
    "available"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/manager/policies

**Danh sách chính sách.** Lấy các phiên bản giá; bản đã công bố không sửa trực tiếp qua API.

Quyền: `manager`. Xử lý tại [src/models/policy.model.ts](../src/models/policy.model.ts), hàm `PolicyModel.list` (action `policies`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng dòng danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/policies

**Tạo chính sách giá.** Cần đủ 8 mức giá không trùng; giá trẻ em đúng tỷ lệ. Ưu đãi luôn đủ 4 người miễn một vé; lịch có startsAt/endsAt.

Quyền: `manager`. Xử lý tại [src/models/policy.model.ts](../src/models/policy.model.ts), hàm `PolicyModel.create` (action `createPolicy`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `policy`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `versionCode` | string | Có | Mã phiên bản chính sách không trùng. |
| `name` | string | Có | Tên hiển thị, không được rỗng. |
| `effectiveAt` | string | Có | Thời điểm bắt đầu hiệu lực, ISO 8601 kèm múi giờ. |
| `childUnderAge` | integer | Không / mặc định | Mốc tuổi được tính trẻ em trong snapshot. |
| `childPayPercent` | integer | Không / mặc định | Tỷ lệ giá trẻ em; tám mức giá phải khớp tỷ lệ này. |
| `rates` | array | Có | Đủ 8 tổ hợp package 60/90 hoặc extension 30/60 × adult/child. |
| `rates[].kind` | string | Có | sale_reduction giảm doanh thu; excess_change hoàn tiền thừa. |
| `rates[].minutes` | integer | Có | Gia hạn 30 hoặc 60 phút. |
| `rates[].age` | string | Có | Nhóm giá adult/child. |
| `rates[].amount` | string | Có | Tiền đồng dạng chuỗi số; có giới hạn số có thể hoàn. |
| `promotions` | array | Không / mặc định | Các cửa sổ ưu đãi [startsAt,endsAt), đủ 4 người miễn một vé. |
| `promotions[].name` | string | Có | Tên hiển thị, không được rỗng. |
| `promotions[].startsAt` | string | Có | Đầu khoảng ưu đãi (bao gồm). |
| `promotions[].endsAt` | string | Có | Cuối khoảng ưu đãi (không bao gồm), sau startsAt. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "versionCode": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "effectiveAt": {
      "type": "string",
      "format": "date-time"
    },
    "childUnderAge": {
      "type": "integer",
      "minimum": 0,
      "maximum": 17,
      "default": 12
    },
    "childPayPercent": {
      "type": "integer",
      "minimum": 0,
      "maximum": 100,
      "default": 70
    },
    "rates": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "package",
              "extension"
            ]
          },
          "minutes": {
            "type": "integer"
          },
          "age": {
            "type": "string",
            "enum": [
              "adult",
              "child"
            ]
          },
          "amount": {
            "type": "string",
            "pattern": "^\\d{1,15}$"
          }
        },
        "required": [
          "kind",
          "minutes",
          "age",
          "amount"
        ]
      },
      "minItems": 8,
      "maxItems": 8
    },
    "promotions": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1,
            "maxLength": 500
          },
          "startsAt": {
            "type": "string",
            "format": "date-time"
          },
          "endsAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "name",
          "startsAt",
          "endsAt"
        ]
      },
      "maxItems": 100,
      "default": []
    }
  },
  "required": [
    "versionCode",
    "name",
    "effectiveAt",
    "rates"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/policies/:policyId/publish

**Công bố chính sách.** Chỉ bản draft được công bố; lượt mở sau effectiveAt nhận snapshot mới.

Quyền: `manager`. Xử lý tại [src/models/policy.model.ts](../src/models/policy.model.ts), hàm `PolicyModel.publish` (action `publishPolicy`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `policyId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {},
  "required": []
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật danh mục/chính sách trong management, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/tables

**Danh sách bàn vận hành.** Trả thông tin bàn và lượt đang mở, không cấp quyền cho thiết bị.

Quyền: `staff`. Xử lý tại [src/models/table.model.ts](../src/models/table.model.ts), hàm `TableModel.listWithOpenVisit` (action `tables`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng bàn, kèm visit_id và order_deadline của lượt mở nếu có.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/tables

**Tạo bàn.** Get the fixed signed QR URL via QL31. Table keys are HMAC-signed with TABLE_QR_SECRET.

Quyền: `manager`. Xử lý tại [src/models/table.model.ts](../src/models/table.model.ts), hàm `TableModel.create` (action `createTable`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `table`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `code` | string | Có | Mã bàn hoặc máy in, không được rỗng. |
| `label` | string | Có | Theo schema chi tiết bên dưới. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "code": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "label": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "code",
    "label"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật ngân hàng trong finance, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## PATCH /api/v1/manager/tables/:tableId/status

**Ngừng/mở danh mục bàn.** Không đổi trạng thái khi bàn còn lượt mở; không phải thao tác mở/đóng lượt phục vụ.

Quyền: `manager`. Xử lý tại [src/models/table.model.ts](../src/models/table.model.ts), hàm `TableModel.setActive` (action `tableStatus`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `tableStatus`.

Tham số đường dẫn: `tableId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `active` | boolean | Có | Cho phép sử dụng; false giữ dữ liệu lịch sử thay vì xóa. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "active": {
      "type": "boolean"
    }
  },
  "required": [
    "active"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật ngân hàng trong finance, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/tables/:tableId/visits

**Mở lượt và tạo vé.** Khóa bàn, chọn chính sách đã công bố, chụp giá/ưu đãi, tạo một tickets cho mỗi người trong cùng transaction operations.

Quyền: `staff`. Xử lý tại [src/models/visit.model.ts](../src/models/visit.model.ts), hàm `VisitModel.open` (action `openVisit`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `open`.

Tham số đường dẫn: `tableId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `adultCount` | integer | Có | Số vé người lớn tạo thêm trong thao tác. |
| `childCount` | integer | Có | Số vé trẻ em tạo thêm trong thao tác. |
| `packageMinutes` | union | Có | Gói buffet 60 hoặc 90 phút, dùng chung cả lượt. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "adultCount": {
      "type": "integer",
      "minimum": 0,
      "maximum": 1000
    },
    "childCount": {
      "type": "integer",
      "minimum": 0,
      "maximum": 1000
    },
    "packageMinutes": {
      "anyOf": [
        {
          "const": 60,
          "type": "number"
        },
        {
          "const": 90,
          "type": "number"
        }
      ]
    }
  },
  "required": [
    "adultCount",
    "childCount",
    "packageMinutes"
  ]
}
```

Kết quả thành công: data={visit,tickets}; visit có id,opened_at,order_deadline,policy_snapshot,current_package_minutes; tickets là các vé đã tạo với ticket_no,age_category,initial_amount_vnd.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/visits

**Danh sách lượt.** Phân trang theo thời điểm mở giảm dần.

Quyền: `staff`. Xử lý tại [src/models/visit.model.ts](../src/models/visit.model.ts), hàm `VisitModel.list` (action `visits`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng dòng visits, phân trang theo opened_at.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/visits/:visitId

**Chi tiết lượt.** Hạn gọi và trạng thái mở/đóng độc lập với trạng thái bill.

Quyền: `staff`. Xử lý tại [src/models/visit.model.ts](../src/models/visit.model.ts), hàm `VisitModel.find` (action `visit`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: data={id,dining_table_id,status,current_package_minutes,opened_at,order_deadline,closed_at}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/visits/:visitId/tickets

**Vé trong lượt.** Theo dõi số vé, nhóm tuổi, tiền gốc, giờ đến/rời.

Quyền: `staff`. Xử lý tại [src/models/ticket.model.ts](../src/models/ticket.model.ts), hàm `TicketModel.list` (action `tickets`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: data là mảng vé trong lượt; vé vô hiệu/rời vẫn giữ trong lịch sử.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/visits/:visitId/guests

**Thêm khách.** Tạo vé theo gói hiện tại và snapshot giá, giữ hạn chung; không thêm sau chốt bill.

Quyền: `staff`. Xử lý tại [src/models/ticket.model.ts](../src/models/ticket.model.ts), hàm `TicketModel.addGuests` (action `addGuests`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `guests`.

Tham số đường dẫn: `visitId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `adultCount` | integer | Có | Số vé người lớn tạo thêm trong thao tác. |
| `childCount` | integer | Có | Số vé trẻ em tạo thêm trong thao tác. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "adultCount": {
      "type": "integer",
      "minimum": 0,
      "maximum": 1000
    },
    "childCount": {
      "type": "integer",
      "minimum": 0,
      "maximum": 1000
    }
  },
  "required": [
    "adultCount",
    "childCount"
  ]
}
```

Kết quả thành công: data là mảng vé mới tạo, mỗi phần tử chứa id,ticket_no,age_category,initial_amount_vnd.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/visits/:visitId/departures

**Ghi khách rời.** Giữ vé và tiền vé; chỉ đánh dấu departed_at, không giảm phí do rời sớm.

Quyền: `staff`. Xử lý tại [src/models/ticket.model.ts](../src/models/ticket.model.ts), hàm `TicketModel.depart` (action `depart`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `depart`.

Tham số đường dẫn: `visitId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `ticketIds` | array | Có | Các UUID vé đúng lượt, không trùng. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "ticketIds": {
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid"
      },
      "minItems": 1,
      "maxItems": 1000
    }
  },
  "required": [
    "ticketIds"
  ]
}
```

Kết quả thành công: data={departed:[ticketId,...]}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## PATCH /api/v1/staff/visits/:visitId/tickets/:ticketId

**Sửa nhóm tuổi nhập nhầm.** Trước chốt bill; audit tuổi trước/sau và tính lại phí nâng/gia hạn bằng correction, giữ khoản phí gốc.

Quyền: `staff`. Xử lý tại [src/models/ticket.model.ts](../src/models/ticket.model.ts), hàm `TicketModel.correctAge` (action `correctTicket`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `correction`.

Tham số đường dẫn: `visitId` (UUID), `ticketId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `ageCategory` | string | Có | Nhóm tuổi sửa lại; hệ thống ghi audit và tính phí tương ứng. |
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "ageCategory": {
      "type": "string",
      "enum": [
        "adult",
        "child"
      ]
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "ageCategory",
    "reason"
  ]
}
```

Kết quả thành công: data={id,ageCategory}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/visits/:visitId/extensions

**Gia hạn 30/60 phút.** Tính phí người còn dùng; chưa hết cộng hạn cũ, đã hết tính từ hiện tại; không cho sau chốt bill.

Quyền: `staff`. Xử lý tại [src/models/visit.model.ts](../src/models/visit.model.ts), hàm `VisitModel.extend` (action `extend`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `time`.

Tham số đường dẫn: `visitId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `minutes` | union | Có | Gia hạn 30 hoặc 60 phút. |
| `reason` | string | Không / mặc định | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "minutes": {
      "anyOf": [
        {
          "const": 30,
          "type": "number"
        },
        {
          "const": 60,
          "type": "number"
        }
      ]
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "minutes"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật ngân hàng trong finance, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/visits/:visitId/upgrade

**Nâng 60 lên 90 phút.** Trước hết giờ và trước gia hạn; cộng đúng 30 phút theo xác nhận người dùng, giữ giờ mở và thu chênh theo vé còn dùng.

Quyền: `staff`. Xử lý tại [src/models/visit.model.ts](../src/models/visit.model.ts), hàm `VisitModel.upgrade` (action `upgrade`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {},
  "required": []
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật ngân hàng trong finance, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/visits/:visitId/devices

**Danh sách máy được cấp.** Không trả token/hash; xem trạng thái để thu hồi từng máy.

Quyền: `staff`. Xử lý tại [src/models/device.model.ts](../src/models/device.model.ts), hàm `DeviceModel.list` (action `devices`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: data là mảng {id,visit_id,joined_at,last_seen_at,revoked_at,revocation_reason}, không có hash.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/devices/:deviceId/revoke

**Thu hồi máy.** Khóa lượt trước khi thu hồi để tuần tự với gửi món; bắt buộc lý do.

Quyền: `staff`. Xử lý tại [src/models/device.model.ts](../src/models/device.model.ts), hàm `DeviceModel.revoke` (action `revokeDevice`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `reason`.

Tham số đường dẫn: `deviceId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "reason"
  ]
}
```

Kết quả thành công: data={revoked:true}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/guest/visits/:visitId

**Khách xem lượt.** Thiết bị chỉ xem lượt được cấp; hết thời hạn vẫn xem được đến khi đóng/thu hồi.

Quyền: `device`. Xử lý tại [src/models/visit.model.ts](../src/models/visit.model.ts), hàm `VisitModel.find` (action `visit`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: data={id,dining_table_id,status,current_package_minutes,opened_at,order_deadline,closed_at}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/guest/menu

**Thực đơn khách.** Chỉ món và nhóm hoạt động; món hết vẫn hiện available=false; trả content_version để gửi món.

Quyền: `device`. Xử lý tại [src/models/menu.model.ts](../src/models/menu.model.ts), hàm `MenuModel.menuOfVisit` (action `menu`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng món {id,name,description,portion_spec,portion_unit,content_version,available,image_storage_key,group_name}. content_version dùng lại trong request gửi đơn.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/guest/visits/:visitId/orders

**Lịch sử đơn chung của bàn.** Máy hợp lệ cùng lượt xem chung; trả số yêu cầu, duyệt, loại sau duyệt và lượng giao hiệu lực.

Quyền: `device`. Xử lý tại [src/models/order.model.ts](../src/models/order.model.ts), hàm `OrderModel.listByVisit` (action `orders`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: data là mảng orders; mỗi đơn có items, mỗi dòng có requested_quantity,approved_quantity,served,excluded_after và snapshot món.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/visits/:visitId/orders

**Đơn của lượt cho nhân viên.** Lấy trạng thái và tiến độ từng dòng để duyệt/giao; phân trang đơn.

Quyền: `staff`. Xử lý tại [src/models/order.model.ts](../src/models/order.model.ts), hàm `OrderModel.listByVisit` (action `orders`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: data là mảng orders; mỗi đơn có items, mỗi dòng có requested_quantity,approved_quantity,served,excluded_after và snapshot món.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/guest/visits/:visitId/orders

**Gửi đơn.** Khóa lượt, kiểm tra hạn và bill, món/nhóm còn hoạt động, available và phiên bản nội dung. Tạo snapshot và chống gửi lặp trong cùng operations transaction.

Quyền: `device`. Xử lý tại [src/models/order.model.ts](../src/models/order.model.ts), hàm `OrderModel.create` (action `createOrder`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `order`.

Tham số đường dẫn: `visitId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `note` | string | Không / mặc định | Ghi chú đơn hoặc món, không phải câu lệnh. |
| `items` | array | Có | Các dòng món hoặc quyết định; xem schema lồng bên dưới. |
| `items[].dishId` | string | Có | UUID món trong management, phải hoạt động và còn đặt được. |
| `items[].quantity` | integer | Có | Số phần nguyên, hoặc số giao hiệu lực mới khi sửa. |
| `items[].contentVersion` | string | Có | Phiên bản món đã xem; lệch phiên bản bị từ chối để khách tải lại. |
| `items[].note` | string | Không / mặc định | Ghi chú đơn hoặc món, không phải câu lệnh. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "note": {
      "type": "string",
      "maxLength": 1000,
      "default": ""
    },
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "dishId": {
            "type": "string",
            "format": "uuid"
          },
          "quantity": {
            "type": "integer",
            "minimum": 1,
            "maximum": 2147483647
          },
          "contentVersion": {
            "type": "string",
            "pattern": "^\\d+$"
          },
          "note": {
            "type": "string",
            "maxLength": 500,
            "default": ""
          }
        },
        "required": [
          "dishId",
          "quantity",
          "contentVersion"
        ]
      },
      "minItems": 1,
      "maxItems": 500
    }
  },
  "required": [
    "items"
  ]
}
```

Kết quả thành công: data là order mới {id,visit_id,creator_session_id,status:"pending",note,received_at,...}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/guest/orders/:orderId/cancel

**Hủy đơn chưa duyệt.** Chỉ máy tạo được hủy pending; muốn đổi món thì gửi đơn mới nếu còn quyền gọi.

Quyền: `device`. Xử lý tại [src/models/order.model.ts](../src/models/order.model.ts), hàm `OrderModel.cancelByGuest` (action `cancelOrder`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `reason`.

Tham số đường dẫn: `orderId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "reason"
  ]
}
```

Kết quả thành công: data là order sau hủy, có status=cancelled,cancelled_at,cancellation_reason.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/orders/:orderId/approve

**Duyệt hoặc từ chối đơn.** Quyết định đủ từng dòng một lần; phần loại bắt buộc lý do; có món duyệt thì tạo phiếu bếp cùng transaction.

Quyền: `staff`. Xử lý tại [src/models/order.model.ts](../src/models/order.model.ts), hàm `OrderModel.approve` (action `approve`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `approve`.

Tham số đường dẫn: `orderId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `items` | array | Có | Các dòng món hoặc quyết định; xem schema lồng bên dưới. |
| `items[].itemId` | string | Có | UUID dòng order_items trong đơn đang duyệt. |
| `items[].quantity` | integer | Có | Số phần nguyên, hoặc số giao hiệu lực mới khi sửa. |
| `items[].reason` | string | Không / mặc định | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "itemId": {
            "type": "string",
            "format": "uuid"
          },
          "quantity": {
            "type": "integer",
            "minimum": 0,
            "maximum": 2147483647
          },
          "reason": {
            "type": "string",
            "minLength": 1,
            "maxLength": 500
          }
        },
        "required": [
          "itemId",
          "quantity"
        ]
      },
      "minItems": 1,
      "maxItems": 500
    }
  },
  "required": [
    "items"
  ]
}
```

Kết quả thành công: data={id,status:"approved"|"rejected"}; phiếu bếp tạo cùng giao dịch nếu có lượng duyệt.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/order-items/:itemId/deliveries

**Ghi một lần giao.** Không vượt phần được duyệt trừ phần loại sau duyệt; đủ thì hoàn tất đơn.

Quyền: `staff`. Xử lý tại [src/models/order.model.ts](../src/models/order.model.ts), hàm `OrderModel.serve` (action `serve`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `quantity`.

Tham số đường dẫn: `itemId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `quantity` | integer | Có | Số phần nguyên, hoặc số giao hiệu lực mới khi sửa. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "quantity": {
      "type": "integer",
      "minimum": 0,
      "maximum": 2147483647
    }
  },
  "required": [
    "quantity"
  ]
}
```

Kết quả thành công: data={orderId,items}; items có lượng giao và loại hiệu lực sau thao tác.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/order-items/:itemId/exclusions

**Loại phần chưa giao.** Giữ lịch sử/lý do; nhân viên phải trao đổi trực tiếp với bếp. Không tự in phiếu điều chỉnh.

Quyền: `staff`. Xử lý tại [src/models/order.model.ts](../src/models/order.model.ts), hàm `OrderModel.exclude` (action `exclude`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `exclude`.

Tham số đường dẫn: `itemId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `quantity` | integer | Có | Số phần nguyên, hoặc số giao hiệu lực mới khi sửa. |
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "quantity": {
      "type": "integer",
      "minimum": 0,
      "maximum": 2147483647
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "quantity",
    "reason"
  ]
}
```

Kết quả thành công: data={orderId,items}; phần bị loại giữ riêng excluded_after.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/deliveries/:deliveryId/corrections

**Sửa số phần giao nhầm.** Lưu trước/sau, lý do, người và giờ; tính từ correction mới nhất; không sửa sau chốt bill.

Quyền: `staff`. Xử lý tại [src/models/order.model.ts](../src/models/order.model.ts), hàm `OrderModel.correctServing` (action `correctServing`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `servingCorrection`.

Tham số đường dẫn: `deliveryId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `quantity` | integer | Có | Số phần nguyên, hoặc số giao hiệu lực mới khi sửa. |
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "quantity": {
      "type": "integer",
      "minimum": 0,
      "maximum": 2147483647
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "quantity",
    "reason"
  ]
}
```

Kết quả thành công: data={orderId,items}; served đã tính correction mới nhất.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/guest/visits/:visitId/payment-requests

**Yêu cầu thanh toán.** Chỉ tạo thông báo, không tự khóa gọi hoặc chốt bill.

Quyền: `device`. Xử lý tại [src/models/request.model.ts](../src/models/request.model.ts), hàm `RequestModel.requestPayment` (action `requestPayment`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {},
  "required": []
}
```

Kết quả thành công: data là payment_requests có id,visit_id,requester_session_id,status=open,requested_at.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/visits/:visitId/payment-requests

**Xem yêu cầu thanh toán.** Lấy các yêu cầu theo lượt, mới nhất trước.

Quyền: `staff`. Xử lý tại [src/models/request.model.ts](../src/models/request.model.ts), hàm `RequestModel.paymentRequestsOfVisit` (action `paymentRequests`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: data là mảng yêu cầu thanh toán trong lượt.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/visits/:visitId/history

**Xem lịch sử lượt.** Trả các correction số khách và lần nâng/gia hạn, có phân trang.

Quyền: `staff`. Xử lý tại [src/models/visit.model.ts](../src/models/visit.model.ts), hàm `VisitModel.history` (action `history`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: data={guestCorrections,timeChanges}, hai mảng có người thao tác, thời điểm và dữ liệu trước/sau.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/guest/visits/:visitId/bill

**Khách xem bill.** Không trả ngân hàng, QR hoặc ảnh chứng từ; draft là dự tính tính từ vé/phí.

Quyền: `device`. Xử lý tại [src/models/invoice.model.ts](../src/models/invoice.model.ts), hàm `InvoiceModel.billOfVisit` (action `bill`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: Nếu draft: data={status,visitId,items,total}. Nếu đã chốt: data={id,visitId,status,invoiceCode,totalDueVnd,paidInFullAt,items,payments,remainingVnd}. Không có bank_account_snapshot hoặc storage key.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/visits/:visitId/bill

**Nhân viên xem bill.** Xem tổng, dòng giá, khoản thu và số còn cần thu; chưa chốt trả dự tính.

Quyền: `staff`. Xử lý tại [src/models/invoice.model.ts](../src/models/invoice.model.ts), hàm `InvoiceModel.billOfVisit` (action `bill`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID). Không có request body.


Kết quả thành công: Nếu draft: data={status,visitId,items,total}. Nếu đã chốt: data={id,visitId,status,invoiceCode,totalDueVnd,paidInFullAt,items,payments,remainingVnd}. Không có bank_account_snapshot hoặc storage key.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/manager/bank-accounts

**Tài khoản nhận tiền.** Dữ liệu thật do người dùng cấu hình, không seed số tài khoản giả.

Quyền: `manager`. Xử lý tại [src/models/bank-account.model.ts](../src/models/bank-account.model.ts), hàm `BankAccountModel.list` (action `banks`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng dòng ngân hàng trong finance, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/bank-accounts

**Thêm tài khoản nhận.** Lưu ngân hàng, số tài khoản, chủ tài khoản trong finance.

Quyền: `manager`. Xử lý tại [src/models/bank-account.model.ts](../src/models/bank-account.model.ts), hàm `BankAccountModel.create` (action `createBank`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `bank`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `bankName` | string | Có | Tên ngân hàng do quán cung cấp. |
| `accountNumber` | string | Có | Số tài khoản thật do quán cấu hình; không công khai trên web khách. |
| `accountHolder` | string | Có | Chủ tài khoản nhận tiền. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "bankName": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "accountNumber": {
      "type": "string",
      "pattern": "^\\d{6,30}$"
    },
    "accountHolder": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "bankName",
    "accountNumber",
    "accountHolder"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật ngân hàng trong finance, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/visits/:visitId/checkout

**Chốt bill.** Khóa lượt, hết đơn chờ/giao; tính vé, nâng/gia hạn và miễn một vé rẻ nhất; giữ snapshot tài khoản cho chuyển khoản.

Quyền: `staff`. Xử lý tại [src/models/invoice.model.ts](../src/models/invoice.model.ts), hàm `InvoiceModel.checkout` (action `checkout`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `checkout`.

Tham số đường dẫn: `visitId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `method` | string | Có | Chọn cash hoặc bank_transfer khi chốt, giữ cùng phương thức khi thu bù. |
| `bankAccountId` | string | Không / mặc định | Bắt buộc với bank_transfer, UUID tài khoản đang hoạt động. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "method": {
      "type": "string",
      "enum": [
        "cash",
        "bank_transfer"
      ]
    },
    "bankAccountId": {
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "method"
  ]
}
```

Kết quả thành công: data là invoices đã chốt, có id,checkout_revision,total_due_vnd,pricing_snapshot,payment_method,status; nhân viên có thể nhận bank_account_snapshot nội bộ. Tổng bằng 0 được đánh dấu paid.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/invoices/:invoiceId/cancel-checkout

**Hủy chốt chưa thu.** Chỉ khi chưa có khoản thu nào; giữ revision/items lịch sử; được gọi lại chỉ khi còn hạn.

Quyền: `staff`. Xử lý tại [src/models/invoice.model.ts](../src/models/invoice.model.ts), hàm `InvoiceModel.cancelCheckout` (action `cancelCheckout`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `reason`.

Tham số đường dẫn: `invoiceId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "reason"
  ]
}
```

Kết quả thành công: data={id,status:"draft"}; lịch sử invoice_items và invoice_events còn nguyên.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/invoices/:invoiceId/payments

**Xác nhận tiền đã nhận.** Tiền mặt thu đủ, tính tiền thừa; chuyển khoản cho thu bù cùng phương thức, bắt buộc verified, mã giao dịch và ảnh. Không tự kiểm tra ngân hàng.

Quyền: `staff`. Xử lý tại [src/models/payment.model.ts](../src/models/payment.model.ts), hàm `PaymentModel.record` (action `recordPayment`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `payment`.

Tham số đường dẫn: `invoiceId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `receivedAmount` | string | Có | Số đồng thực nhận đã đối chiếu, dạng chuỗi chữ số để tránh lỗi số thực. |
| `verified` | boolean | Có | Phải true: nhân viên chịu trách nhiệm xác minh tiền thực nhận. |
| `bankReference` | string | Không / mặc định | Mã giao dịch ngân hàng; không trùng cùng tài khoản nhận/hoàn. |
| `evidence` | object | Không / mặc định | Ảnh giao dịch dạng base64 thuần, tối đa 5 MB sau giải mã; không kèm data URL. |
| `evidence.base64` | string | Có | Dữ liệu ảnh mã hóa base64, lưu riêng ngoài thư mục public. |
| `evidence.mediaType` | string | Có | image/png, image/jpeg hoặc image/webp; kiểm tra chữ ký đầu tệp. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "receivedAmount": {
      "type": "string",
      "pattern": "^\\d{1,15}$"
    },
    "verified": {
      "const": true,
      "type": "boolean"
    },
    "bankReference": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "evidence": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "base64": {
          "type": "string",
          "minLength": 1,
          "maxLength": 7000000
        },
        "mediaType": {
          "type": "string",
          "enum": [
            "image/png",
            "image/jpeg",
            "image/webp"
          ]
        }
      },
      "required": [
        "base64",
        "mediaType"
      ]
    }
  },
  "required": [
    "receivedAmount",
    "verified"
  ]
}
```

Kết quả thành công: data={payment,paidInFull,remainingVnd}; payment có received_amount_vnd,cash_change_vnd,applied_amount_vnd.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/payments/:paymentId/refunds

**Ghi nhận tiền thực hoàn.** Hoàn cùng phương thức, không vượt lượng có thể hoàn; sale_reduction giảm doanh thu, excess_change chỉ dòng tiền; giữ trạng thái bill paid.

Quyền: `staff`. Xử lý tại [src/models/payment.model.ts](../src/models/payment.model.ts), hàm `PaymentModel.refund` (action `refund`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `refund`.

Tham số đường dẫn: `paymentId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `kind` | string | Có | sale_reduction giảm doanh thu; excess_change hoàn tiền thừa. |
| `amount` | string | Có | Tiền đồng dạng chuỗi số; có giới hạn số có thể hoàn. |
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |
| `bankReference` | string | Không / mặc định | Mã giao dịch ngân hàng; không trùng cùng tài khoản nhận/hoàn. |
| `evidence` | object | Không / mặc định | Ảnh giao dịch dạng base64 thuần, tối đa 5 MB sau giải mã; không kèm data URL. |
| `evidence.base64` | string | Có | Dữ liệu ảnh mã hóa base64, lưu riêng ngoài thư mục public. |
| `evidence.mediaType` | string | Có | image/png, image/jpeg hoặc image/webp; kiểm tra chữ ký đầu tệp. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "sale_reduction",
        "excess_change"
      ]
    },
    "amount": {
      "type": "string",
      "pattern": "^\\d{1,15}$"
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "bankReference": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "evidence": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "base64": {
          "type": "string",
          "minLength": 1,
          "maxLength": 7000000
        },
        "mediaType": {
          "type": "string",
          "enum": [
            "image/png",
            "image/jpeg",
            "image/webp"
          ]
        }
      },
      "required": [
        "base64",
        "mediaType"
      ]
    }
  },
  "required": [
    "kind",
    "amount",
    "reason"
  ]
}
```

Kết quả thành công: data là refund có id,payment_id,invoice_id,refund_kind,amount_vnd,method,reason,actual_refunded_at.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/payments/:paymentId/corrections

**Sửa số tiền đã ghi nhận nhầm.** Không chuyển tiền; giữ payment gốc, ghi trước/sau. Phiên bản này chỉ sửa số thực nhận và tiền thừa, giữ nguyên số áp dụng bill; muốn giảm giá bán phải ghi refund sale_reduction.

Quyền: `staff`. Xử lý tại [src/models/payment.model.ts](../src/models/payment.model.ts), hàm `PaymentModel.correct` (action `correctPayment`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `paymentCorrection`.

Tham số đường dẫn: `paymentId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `receivedAmount` | string | Có | Số đồng thực nhận đã đối chiếu, dạng chuỗi chữ số để tránh lỗi số thực. |
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "receivedAmount": {
      "type": "string",
      "pattern": "^\\d{1,15}$"
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "receivedAmount",
    "reason"
  ]
}
```

Kết quả thành công: data là payment_corrections với received_before_vnd/received_after_vnd,change_before_vnd/change_after_vnd,applied_before_vnd/applied_after_vnd,correction_no và reason; payment gốc không đổi.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/visits/:visitId/tickets/:ticketId/invalidate

**Vô hiệu vé nhập dư.** Chỉ sửa vé cho người thực tế chưa dùng buffet trước chốt; bắt buộc lý do, không dùng cho khách đã ăn rồi rời sớm. Giữ audit và không cho vô hiệu vé cuối.

Quyền: `staff`. Xử lý tại [src/models/ticket.model.ts](../src/models/ticket.model.ts), hàm `TicketModel.invalidate` (action `invalidateTicket`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `reason`.

Tham số đường dẫn: `visitId` (UUID), `ticketId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "reason"
  ]
}
```

Kết quả thành công: data={id,invalidated:true}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/visits/:visitId/payment-requests/:requestId/handle

**Tiếp nhận yêu cầu thanh toán.** Đánh dấu handled cùng người và giờ; không tự chốt bill hoặc thu tiền.

Quyền: `staff`. Xử lý tại [src/models/request.model.ts](../src/models/request.model.ts), hàm `RequestModel.handlePaymentRequestOfVisit` (action `handlePaymentRequest`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `visitId` (UUID), `requestId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {},
  "required": []
}
```

Kết quả thành công: data là yêu cầu với status=handled,handled_at,handled_by.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/invoices/:invoiceId/provisional-print

**Đặt in tạm tính.** Chỉ bill checkout; snapshot số còn cần thu và dữ liệu ngân hàng nếu chuyển khoản; ghi finance outbox, không tạo payment.

Quyền: `staff`. Xử lý tại [src/models/invoice.model.ts](../src/models/invoice.model.ts), hàm `InvoiceModel.printProvisional` (action `provisional`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `print`.

Tham số đường dẫn: `invoiceId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `printerId` | string | Có | UUID máy in đang hoạt động trong operations. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "printerId": {
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "printerId"
  ]
}
```

Kết quả thành công: data={id,status:"pending"}; id là outbox và sẽ là job ID sau dispatch.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/invoices/:invoiceId/paid-print

**Đặt in bill đã thanh toán.** Chỉ bill paid; ghi outbox với chi tiết tiền, không đưa danh sách món buffet vào bill.

Quyền: `staff`. Xử lý tại [src/models/invoice.model.ts](../src/models/invoice.model.ts), hàm `InvoiceModel.printPaidBill` (action `paidBill`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `print`.

Tham số đường dẫn: `invoiceId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `printerId` | string | Có | UUID máy in đang hoạt động trong operations. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "printerId": {
      "type": "string",
      "format": "uuid"
    }
  },
  "required": [
    "printerId"
  ]
}
```

Kết quả thành công: data={id,status:"pending"}; đây là yêu cầu in, không phải khoản thu mới.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/visits/:visitId/close

**Đóng lượt.** Yêu cầu guestsLeft=true, không còn đơn chờ/giao, bill paid; thu hồi máy và ghi khách đã rời trong transaction operations.

Quyền: `staff`. Xử lý tại [src/models/visit.model.ts](../src/models/visit.model.ts), hàm `VisitModel.close` (action `closeVisit`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `close`.

Tham số đường dẫn: `visitId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `guestsLeft` | boolean | Có | Phải true: nhân viên xác nhận khách thực tế đã rời bàn. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "guestsLeft": {
      "const": true,
      "type": "boolean"
    }
  },
  "required": [
    "guestsLeft"
  ]
}
```

Kết quả thành công: data là visits có status=closed,closed_at,closed_by; các phiên thiết bị bị thu hồi.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/manager/invoices

**Danh sách bill để đối chiếu.** Quản lý có quyền đọc, không kế thừa quyền thu/hoàn.

Quyền: `manager`. Xử lý tại [src/models/invoice.model.ts](../src/models/invoice.model.ts), hàm `InvoiceModel.list` (action `invoices`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng {id,visit_id,invoice_code,status,total_due_vnd,paid_in_full_at}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/internal/invoices/:invoiceId/attachments

**Danh sách chứng từ.** Nhân viên/quản lý được xem metadata, không trả khóa storage; khách không có quyền.

Quyền: `internal`. Xử lý tại [src/models/invoice.model.ts](../src/models/invoice.model.ts), hàm `InvoiceModel.attachments` (action `attachments`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `invoiceId` (UUID). Không có request body.


Kết quả thành công: data là mảng {id,payment_id,refund_id,media_type,byte_size,uploaded_at}. Dùng id gọi endpoint content.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/internal/attachments/:attachmentId/content

**Đọc ảnh chứng từ.** Xác thực trước khi đọc tệp riêng; Content-Type khớp metadata và Cache-Control no-store.

Quyền: `internal`. Xử lý tại [src/controllers/legacy.controller.ts](../src/controllers/legacy.controller.ts), action `attachment`; đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `attachmentId` (UUID). Không có request body.


Kết quả thành công: Nội dung ảnh binary có Content-Type theo metadata.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/printers

**Danh sách máy in.** Ban đầu cấu hình máy giả lập; không giả định model hoặc IP máy thật.

Quyền: `staff`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.listPrinters` (action `printers`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng dòng cấu hình máy in trong operations, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/printers

**Tạo máy in giả lập.** connection_mode=simulation; chưa triển khai cấu hình giao thức máy LAN thật.

Quyền: `manager`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.createPrinter` (action `createPrinter`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `printer`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `code` | string | Có | Mã bàn hoặc máy in, không được rỗng. |
| `name` | string | Có | Tên hiển thị, không được rỗng. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "code": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "code",
    "name"
  ]
}
```

Kết quả thành công: data là dòng đã tạo/cập nhật cấu hình máy in trong operations, với UUID id và các trường nghiệp vụ vừa gửi; các trường mặc định/timestamp lấy từ database.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/print-agents

**Cấp credential agent.** Token agent khác token người dùng, không cấp thông tin kết nối database.

Quyền: `manager`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.createAgent` (action `createAgent`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `agent`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `name` | string | Có | Tên hiển thị, không được rỗng. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "name"
  ]
}
```

Kết quả thành công: data={id,name,token}; token chỉ dùng cho agent, không phải tài khoản staff.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/manager/print-agents/:agentId/revoke

**Thu hồi agent.** active=false và revoked_at; agent không xác thực được ở yêu cầu tiếp theo.

Quyền: `manager`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.revokeAgent` (action `revokeAgent`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `agentId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {},
  "required": []
}
```

Kết quả thành công: data={id}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/staff/print-jobs

**Theo dõi phiếu in.** Xem queued/claimed/sending/printed/failed/unknown; không suy trạng thái món/tiền từ kết quả in.

Quyền: `staff`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.listJobs` (action `jobs`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng phiếu {id,order_id,invoice_id,document_type,status,safe_to_retry,created_at,finished_at}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/print-outbox/dispatch

**Chuyển outbox sang hàng đợi.** Chuyển snapshot finance sang operations với ID cố định; gửi lại không tạo trùng. Có worker nền tự gọi cùng logic.

Quyền: `staff`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.dispatch` (action `dispatch`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {},
  "required": []
}
```

Kết quả thành công: data={delivered:n}; n là số outbox chuyển thành công trong lượt tối đa 20.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/staff/print-jobs/:jobId/reprint

**Yêu cầu in lại.** Chỉ phiếu đã kết thúc, bắt buộc lý do; tạo job mới liên kết gốc, không thay giao dịch.

Quyền: `staff`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.reprint` (action `reprint`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `reprint`.

Tham số đường dẫn: `jobId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `reason` | string | Có | Lý do nghiệp vụ, bắt buộc ở thao tác sửa/hủy/loại/hoàn/in lại. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  },
  "required": [
    "reason"
  ]
}
```

Kết quả thành công: data={id,status:"queued"}; ID mới liên kết original_job_id.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/print-agent/jobs/claim

**Agent nhận việc.** SKIP LOCKED, lease 2 phút, tạo attempt; lease hết thành unknown, không tự in lại.

Quyền: `agent`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.claim` (action `claim`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Request body phải là JSON; với schema empty gửi `{}`.

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {},
  "required": []
}
```

Kết quả thành công: data={job:null} nếu hết việc, hoặc {job,attempt:{id,attempt_no}}; job có document_snapshot để agent dựng phiếu.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/print-agent/jobs/:jobId/sending

**Agent báo sắp gửi.** Bắt buộc đúng agent sở hữu lease; gọi trước khi gửi byte đến máy in.

Quyền: `agent`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.markSending` (action `sending`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Tham số đường dẫn: `jobId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {},
  "required": []
}
```

Kết quả thành công: data={id,status:"sending"}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## POST /api/v1/print-agent/jobs/:jobId/result

**Agent báo kết quả.** printed phải đi qua sending; failed_safe chỉ khi bytesSent=0; unknown cần người kiểm tra.

Quyền: `agent`. Xử lý tại [src/models/print.model.ts](../src/models/print.model.ts), hàm `PrintModel.recordResult` (action `printResult`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `printResult`.

Tham số đường dẫn: `jobId` (UUID). Request body phải là JSON; với schema empty gửi `{}`.

| Trường | Kiểu | Bắt buộc | Giải thích |
|---|---|---|---|
| `status` | string | Có | Kết quả in; unknown khi không chắc, failed_safe chỉ nếu chưa gửi byte. |
| `bytesSent` | string | Có | Số byte đã gửi, chuỗi số nguyên không âm. |
| `detail` | string | Không / mặc định | Mô tả lỗi/kiểm tra của agent. |

Schema đầy đủ của body (các điều kiện liên bảng và trạng thái còn được service kiểm tra):

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "status": {
      "type": "string",
      "enum": [
        "printed",
        "failed_safe",
        "unknown"
      ]
    },
    "bytesSent": {
      "type": "string",
      "pattern": "^\\d{1,15}$"
    },
    "detail": {
      "type": "string",
      "maxLength": 1000
    }
  },
  "required": [
    "status",
    "bytesSent"
  ]
}
```

Kết quả thành công: data={id,status:"printed"|"failed"|"unknown"}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/manager/reports/revenue

**Doanh thu và dòng tiền.** from/to là ngày kinh doanh, khoảng [from 09:00,to 09:00) giờ Việt Nam; doanh thu từ bill paid trừ sale_reduction.

Quyền: `manager`. Xử lý tại [src/models/report.model.ts](../src/models/report.model.ts), hàm `ReportModel.revenue` (action `revenue`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng {day,revenue_vnd,cash_in_vnd,cash_out_vnd}; tiền là chuỗi, ngày là ngày kinh doanh.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/manager/reports/visits

**Khách và thời gian bàn.** Đếm vé hợp lệ, thời gian mở→đóng thực tế; lượt chưa đóng có table_seconds=null.

Quyền: `manager`. Xử lý tại [src/models/report.model.ts](../src/models/report.model.ts), hàm `ReportModel.visits` (action `visitReport`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng {id,dining_table_id,opened_at,closed_at,table_seconds,participants}.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## GET /api/v1/manager/reports/wait-times

**Thời gian chờ phần thực giao.** Chỉ dòng có giao hiệu lực trong đơn completed; từ nhận đơn đến lần giao hiệu lực cuối; phần bị loại không giả làm đã giao.

Quyền: `manager`. Xử lý tại [src/models/report.model.ts](../src/models/report.model.ts), hàm `ReportModel.dishWaits` (action `waitReport`); đầu vào do [schemas.ts](../src/validators/schemas.ts) kiểm tra với schema `empty`.

Không có tham số đường dẫn. Không có request body.


Kết quả thành công: data là mảng {item_id,dish_name_snapshot,served_quantity,wait_seconds} cho lượng thực giao trong đơn completed.

Lỗi và retry: thao tác bị từ chối không được coi là đã thực hiện; lỗi trong transaction được rollback tại database đó. Với ghi có receipt, sau mất phản hồi dùng lại cùng key và nội dung. Các điều kiện từ chối cụ thể nằm trong mô tả nghiệp vụ và bảng mã lỗi đầu tài liệu. Dùng requestId để đối chiếu log.

## Nguồn và phạm vi

Đối chiếu ba SQL gốc trong [modules](../../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/database/modules/README.md), [nghiệp vụ](../../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/requirements.md) và [TD08](../../../../Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/thay-doi-2026-10-24-qr-thanh-toan.md). Đường dẫn này chỉ dùng khi giữ cấu trúc workspace hiện tại. Đọc README để biết các giới hạn chưa triển khai.

## Fixed table QR and guest devices

All paths below are under /api/v1. UI responses are wrapped in data.

| ID | Endpoint | Contract |
|---|---|---|
| QL32 | GET /manager/tables?limit=20 | Manager only. Returns paginated tables with id, code, name, active and hasOpenVisit. |
| NV32 | POST /staff/visits/{visitId}/checkout | Empty JSON body; snapshots the current receiving account. |
| QL25–QL26 | GET or PUT /manager/bank-account | PUT requires six-digit bankBin. |
| QL31 | GET /manager/tables/{tableId}/qr | { tableCode, url }. Manager cookie. |
| CC02 | GET /public/tables/{tableCode}/entry?k=... | entryState open or not_open. Unknown table or wrong key returns 404. |
| KH01 | POST /guest/activations | Send tableCode, tableKey, guestName, phoneNumber, turnstileToken. Returns sd_guest and device { id, guestName, phoneNumber }. Wrong key returns 404, invalid identity 422, invalid Turnstile 403 TURNSTILE_FAILED, closed table 409 TABLE_NOT_OPEN. |
| KH02 | GET /guest/current | Returns own device profile, visit, csrfToken and chatLastMessageAt. |
| NV13 | GET /staff/visits/{visitId}/devices | Lists active devices first. Includes guest identity, timestamps, revocation reason, audit and orderCount. |
| NV49 | PATCH /staff/device-sessions/{sessionId} | Send guestName and/or phoneNumber with Idempotency-Key. Invalid identity returns 422. Only an open visit permits edits. |
| NV16 | POST /staff/device-sessions/{sessionId}/revocations | Send reason. Guest SSE emits session-ended. Rescanning creates a new session. |
| NV17 | GET /staff/orders?deviceSessionId=... | Optional device filter. Staff orders, assistance and payment requests expose the originating device profile. |
| NV36/NV37 | POST /staff/invoices/{invoiceId}/payments or /payment-confirmations | Full payment queues the receipt and attempts to close the visit. Response includes visitClosed and, on closing failure, visitCloseError. NV12 can retry closing. |
| KH08/NV31/NV34 | Bill and print preview | guestInfo is { name, phoneNumber } for one distinct active number or { count }. Guest responses only expose their own phone. |
| KH14/NV47 | Guest and staff chat | senderName in both. Staff sees guest phoneNumber and deviceSessionId. |

NV02 no longer returns visitQr. NV14, NV15 and legacy activation and invitation endpoints return 404. KH01 rejects activationCode and visitQr. SSE HT01 adds chatLastMessageAt. HT02 exposes hasNewGuestMessage and chatLastMessageAt per table.

Set TABLE_QR_SECRET, TURNSTILE_SECRET_KEY, and PUBLIC_WEB_URL before startup. List the three frontend origins in CORS_ORIGIN. For Cloudflare Tunnel configure CLOUDFLARE_TRUSTED_PROXIES=127.0.0.1,::1 and set STAFF_NETWORKS to the restaurant public IP CIDRs. Configure frontend fetch with credentials: 'include'. Apply database migrations before production.
