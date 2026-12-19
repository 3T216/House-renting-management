# Tài liệu API

Máy chủ Express, giao tiếp bằng JSON. Mã nguồn: `server/src/routes` (đường dẫn và quyền), `server/src/validation` (dữ liệu được phép gửi), `server/src/controllers` (xử lý). Tổng cộng **58 API**.

## 1. Quy ước chung

**Địa chỉ gốc.** Khi chạy dev: `http://localhost:5000` (giao diện Vite ở cổng 5173 gọi sang). Khi chạy thật: một cổng, cùng nguồn với giao diện.

**Đăng nhập.** Gọi `POST /api/auth/login` lấy `token`, rồi gửi kèm mọi yêu cầu khác:

```http
Authorization: Bearer <token>
```

Token sống 7 ngày. Vai trò được đọc từ cơ sở dữ liệu mỗi lần gọi.

**Ký hiệu quyền** dùng trong các bảng:

| Ký hiệu | Nghĩa |
|---|---|
| Công khai | Không cần đăng nhập |
| Đã đăng nhập | Chủ trọ hoặc khách thuê đều gọi được; dữ liệu trả về được lọc theo người gọi |
| L | Chỉ chủ trọ (`LANDLORD`) |
| T | Chỉ khách thuê (`TENANT`) |

**Lỗi luôn có dạng** `{ "message": "..." }` bằng tiếng Việt. Lỗi kiểm tra dữ liệu có thêm `errors`:

```json
{
  "message": "Số điện mới là bắt buộc.",
  "errors": [{ "field": "electricityNew", "message": "Số điện mới là bắt buộc." }]
}
```

| Mã | Khi nào |
|---|---|
| 200, 201 | Thành công (201 khi tạo mới) |
| 400 | Dữ liệu gửi lên sai (thiếu, sai kiểu, ngoài khoảng cho phép), mã trong đường dẫn không phải số |
| 401 | Chưa đăng nhập, phiên hỏng hoặc hết hạn, tài khoản không còn |
| 403 | Đăng nhập rồi nhưng không đủ quyền (khách gọi API chủ trọ, khách xem dữ liệu của người khác) |
| 404 | Không có bản ghi, hoặc bản ghi thuộc người khác mà người gọi không được biết là có |
| 409 | Trái trạng thái hiện tại (nộp bill hóa đơn đã trả, lập hóa đơn trùng, trả phòng khi còn bill chờ duyệt...) |
| 429 | Đăng nhập sai quá nhiều lần |
| 500 | Lỗi không lường trước; chi tiết chỉ ghi ở log máy chủ |

**Kiểu dữ liệu.** Tiền là số (đồng). Ngày gửi lên dạng `"2026-12-31"` hoặc chuỗi ISO; ngày trả về dạng ISO (`"2026-12-31T00:00:00.000Z"`, ngày thuần nằm ở 00:00 UTC). Ô để trống (`""`) với trường tùy chọn coi như không gửi.

Dưới đây dùng `{token}` thay cho chuỗi token thật. Các ví dụ phản hồi đã rút gọn bớt trường.

## 2. Danh sách API

### 2.1. Hệ thống và tài khoản

| API | Quyền | Mô tả |
|---|---|---|
| `GET /api/health` | Công khai | Kiểm tra máy chủ còn sống (dùng cho health check khi triển khai) |
| `GET /api/config` | Công khai | `{ demoMode, passwordMinLength }`: giao diện biết có hiện nút đăng nhập nhanh không |
| `POST /api/auth/register` | Công khai | Đăng ký tài khoản **Khách thuê** (không có cách tự đăng ký Chủ trọ) |
| `POST /api/auth/login` | Công khai | Đăng nhập, trả `token` và `user` |
| `GET /api/auth/me` | Đã đăng nhập | Thông tin người đang đăng nhập, kèm hợp đồng đang ở |
| `PUT /api/auth/profile` | Đã đăng nhập | Sửa họ tên, số điện thoại, CCCD, ảnh đại diện |
| `PUT /api/auth/change-password` | Đã đăng nhập | Đổi mật khẩu |

```http
POST /api/auth/register
Content-Type: application/json

{ "email": "lan@gmail.com", "password": "123456", "fullName": "Nguyễn Thị Lan", "phone": "0901234567", "identityCard": "038100001111" }
```

`email` đúng định dạng, `password` từ 6 đến 72 ký tự, `fullName` tối đa 100 ký tự; `phone` (8 đến 20 ký tự số hoặc `+().-`) và `identityCard` (9 đến 12 chữ số) tùy chọn. Trường `role` nếu có bị bỏ qua. Trả `201`:

```json
{
  "message": "Đăng ký tài khoản thành công!",
  "token": "eyJhbGciOi...",
  "user": { "id": 5, "email": "lan@gmail.com", "fullName": "Nguyễn Thị Lan", "role": "TENANT", "contracts": [] }
}
```

```http
POST /api/auth/login
Content-Type: application/json

{ "email": "admin@gmail.com", "password": "admin123" }
```

```json
{
  "message": "Đăng nhập thành công!",
  "token": "eyJhbGciOi...",
  "user": { "id": 1, "email": "admin@gmail.com", "fullName": "Nguyễn Văn Quản Lý", "role": "LANDLORD", "contracts": [] }
}
```

Sai email hoặc mật khẩu: `401` "Email hoặc mật khẩu không chính xác." Quá 10 lần sai trong 15 phút với cùng cặp (IP, email): `429`.

`PUT /api/auth/profile`: các trường `fullName`, `phone`, `identityCard`, `avatarUrl` (phải là đường dẫn http hoặc https) đều tùy chọn; không gửi là giữ nguyên, gửi chuỗi rỗng là xóa giá trị. `PUT /api/auth/change-password`: `{ "oldPassword": "...", "newPassword": "..." }`; mật khẩu cũ sai trả `400`.

### 2.2. Phòng

| API | Quyền | Mô tả |
|---|---|---|
| `GET /api/rooms` | Đã đăng nhập | Danh sách phòng kèm hợp đồng đang ở. Lọc `?status=` và `?floor=`. **Khách chỉ thấy phòng mình đang thuê** |
| `GET /api/rooms/:id` | Đã đăng nhập | Chi tiết phòng, 6 kỳ điện nước, 6 hóa đơn, 5 phản ánh gần nhất. Khách chỉ xem được phòng mình đang thuê và chỉ thấy dữ liệu của mình |
| `POST /api/rooms` | L | Thêm phòng |
| `PUT /api/rooms/:id` | L | Sửa phòng (gửi những trường muốn đổi) |
| `DELETE /api/rooms/:id` | L | Xóa phòng chưa có lịch sử; có rồi thì `409` gợi ý chuyển sang Ngừng sử dụng |

```http
POST /api/rooms
Authorization: Bearer {token}

{ "roomCode": "P303", "floor": 3, "area": 24.5, "basePrice": 3300000, "maxOccupants": 2, "amenities": "Điều hòa, Nóng lạnh" }
```

`roomCode` tối đa 20 ký tự, không trùng (trùng thì `409`); `floor` từ 0 đến 100; `area`, `basePrice` lớn hơn 0; `maxOccupants` từ 1 đến 20 (mặc định 2); `status` chỉ nhận `VACANT` (mặc định), `MAINTENANCE`, `INACTIVE`. Trả `201` `{ "message": "Thêm phòng mới thành công!", "room": {...} }`.

`PUT /api/rooms/:id` có hai luật riêng: phòng **đang có người ở** thì không đổi `status` được (`409`), và không giảm `maxOccupants` xuống dưới số người đang ở; không ai gán tay `status: "RENTED"` được (`400`).

### 2.3. Khách thuê

Toàn bộ nhóm này chỉ dành cho chủ trọ (L).

| API | Mô tả |
|---|---|
| `GET /api/tenants` | Danh sách khách kèm hợp đồng đang ở (`activeContracts`) và tổng nợ (`outstandingDebt`). Tìm bằng `?q=` theo tên, email, số điện thoại, CCCD, mã phòng; không phân biệt dấu và hoa thường |
| `GET /api/tenants/:id` | Hồ sơ một khách: mọi hợp đồng (kèm người ở cùng), mọi hóa đơn, tổng nợ |
| `POST /api/tenants` | Tạo tài khoản khách (chủ trọ đặt mật khẩu ban đầu) |
| `PUT /api/tenants/:id` | Sửa họ tên, email, số điện thoại, CCCD |
| `PUT /api/tenants/:id/reset-password` | Đặt lại mật khẩu: `{ "password": "..." }` |

```json
// GET /api/tenants?q=nam, rút gọn
[
  {
    "id": 2, "email": "hoang.nam@gmail.com", "fullName": "Trần Hoàng Nam", "phone": "0987654321",
    "activeContracts": [{ "id": 1, "status": "ACTIVE", "endDate": "2027-01-08T00:00:00.000Z", "roomId": 1, "roomCode": "P101" }],
    "outstandingDebt": 4224500
  }
]
```

`outstandingDebt` cộng các hóa đơn `UNPAID`, `OVERDUE`, `PENDING_APPROVAL`. Email trùng với tài khoản khác: `409`. Chỉ thao tác được trên tài khoản khách, không phải tài khoản chủ trọ (`404`).

### 2.4. Hợp đồng

| API | Quyền | Mô tả |
|---|---|---|
| `GET /api/contracts` | Đã đăng nhập | Danh sách hợp đồng, lọc `?status=`, `?roomId=`, `?tenantId=` (chỉ chủ trọ dùng được `tenantId`). Khách chỉ thấy hợp đồng của mình |
| `GET /api/contracts/:id` | Đã đăng nhập | Chi tiết hợp đồng; khách xem hợp đồng người khác bị `403` |
| `POST /api/contracts` | L | Lập hợp đồng, phòng thành `RENTED` |
| `PUT /api/contracts/:id/renew` | L | Gia hạn |
| `GET /api/contracts/:id/settlement` | L | Xem trước quyết toán khi trả phòng |
| `PUT /api/contracts/:id/terminate` | L | Thanh lý, trả phòng |
| `PUT /api/contracts/:id/occupants` | L | Thay **cả danh sách** người ở cùng |

```http
POST /api/contracts
Authorization: Bearer {token}

{
  "roomId": 2, "tenantId": 5,
  "startDate": "2026-12-20", "endDate": "2027-12-19",
  "depositAmount": 3800000, "monthlyRent": 3800000,
  "occupants": [{ "fullName": "Nguyễn Văn Hùng", "phone": "0911222333" }]
}
```

Trả `201` `{ "message": "Lập hợp đồng thuê phòng thành công!", "contract": {...} }`. Từ chối (`409` hoặc `400`) khi: phòng không `VACANT`, người thuê không phải Khách thuê, ngày kết thúc không sau ngày bắt đầu, tiền thuê không dương, tổng số người vượt `maxOccupants`.

`PUT /api/contracts/:id/renew`: `{ "endDate": "2027-12-31", "monthlyRent": 3900000 }` (`monthlyRent` tùy chọn). Ngày kết thúc mới phải sau ngày cũ và chưa qua. Hợp đồng `EXPIRED` được gia hạn thì về `ACTIVE`. Hợp đồng đã `TERMINATED`: `409`.

```http
GET /api/contracts/3/settlement?damageFee=500000
```

```json
{
  "contractId": 3, "deposit": 3600000, "debt": 8871500, "damageFee": 500000,
  "deduction": 9371500, "refund": 0, "shortfall": 5771500,
  "unpaidInvoices": [{ "id": 15, "month": 10, "year": 2026, "totalAmount": 4526000, "status": "OVERDUE" }],
  "pendingApprovalCount": 0, "pendingInvoices": []
}
```

```http
PUT /api/contracts/3/terminate
Authorization: Bearer {token}

{ "damageFee": 500000, "settlementNote": "Hỏng khóa cửa", "collectedRemaining": true }
```

`damageFee` mặc định 0; `collectedRemaining: true` là chủ trọ xác nhận **đã thu phần cọc còn thiếu** (chỉ cần khi `shortfall > 0`). Thiếu mà không xác nhận trả `409` kèm `shortfall`, `deposit`, `deduction` để giao diện hiện số. Còn bill `PENDING_APPROVAL` cũng `409`. Thành công:

```json
{
  "message": "Đã thanh lý và kết thúc hợp đồng thuê thành công!",
  "contract": { "id": 3, "status": "TERMINATED", "damageFee": 500000, "depositRefund": 0 },
  "settlement": { "deposit": 3600000, "debt": 8871500, "deduction": 9371500, "refund": 0, "shortfall": 5771500, "settledInvoices": 3 }
}
```

Chi tiết cách tính ở [nghiep-vu.md](nghiep-vu.md#6-trả-phòng-và-quyết-toán).

### 2.5. Điện nước

| API | Quyền | Mô tả |
|---|---|---|
| `GET /api/utilities` | Đã đăng nhập | Danh sách kỳ ghi số, lọc `?month=`, `?year=`, `?roomId=`. Khách chỉ thấy các kỳ từ tháng bắt đầu thuê trở đi, của phòng mình |
| `GET /api/utilities/latest/:roomId` | Đã đăng nhập | Kỳ ghi mới nhất của phòng (hoặc `null`) |
| `GET /api/utilities/status` | L | Từng phòng đang có người trong một tháng (`?month=&year=`, mặc định tháng này): đã ghi số chưa, đã có hóa đơn chưa, số kỳ trước |
| `POST /api/utilities/record` | L | Ghi hoặc sửa chỉ số điện nước của một phòng trong một tháng |

```http
POST /api/utilities/record
Authorization: Bearer {token}

{ "roomId": 1, "month": 12, "year": 2026, "electricityNew": 1899, "waterNew": 86 }
```

Thêm `electricityOld`, `waterOld` khi là kỳ đầu của phòng hoặc khi `"meterReplaced": true`; còn lại số cũ do máy chủ lấy từ kỳ trước, gửi lên cũng bị bỏ qua. Trả `201` khi ghi mới, `200` khi sửa:

```json
{
  "message": "Ghi nhận chỉ số điện nước thành công!",
  "reading": { "id": 6, "roomId": 1, "month": 12, "year": 2026, "electricityOld": 1772, "electricityNew": 1899, "waterOld": 80, "waterNew": 86, "meterReplaced": false },
  "consumption": { "electricityKwh": 127, "waterM3": 6 }
}
```

Lỗi `409` thường gặp: phòng chưa có người thuê; kỳ đã có hóa đơn nên khóa sửa; ghi chen kỳ cũ; không phải kỳ gần nhất. `400`: số mới nhỏ hơn số cũ, tháng tương lai, kỳ đầu thiếu số cũ.

`GET /api/utilities/status` trả mảng; mỗi phần tử: `roomId`, `roomCode`, `floor`, `contractId`, `tenantName`, `contractCoversMonth`, `monthlyRent`, `stayedDays` (số ngày ở tính từ ngày vào), `daysInMonth`, `hasReading`, `hasInvoice` (xét theo hợp đồng đang ở), `reading`, `previous`, `invoice` (`{ id, status, totalAmount }`).

### 2.6. Hóa đơn

| API | Quyền | Mô tả |
|---|---|---|
| `GET /api/invoices` | Đã đăng nhập | Danh sách, lọc `?month=`, `?year=`, `?status=`, `?roomId=`. Khách chỉ thấy hóa đơn của mình và không thấy hóa đơn đã hủy |
| `GET /api/invoices/:id` | Đã đăng nhập | Chi tiết: kèm `utilityReading` (chỉ số cũ, mới), `rates`, `usageCarried`, `paymentInfo` (tài khoản ngân hàng, nội dung chuyển khoản, link mã VietQR) |
| `POST /api/invoices/generate` | L | Lập hóa đơn một phòng một tháng (cũng dùng để lập lại hóa đơn đã hủy) |
| `POST /api/invoices/generate-bulk` | L | Lập cho mọi phòng đang có người trong một tháng |
| `POST /api/invoices/:id/submit-payment` | T | Khách nộp bill, đưa hóa đơn sang `PENDING_APPROVAL` |
| `PUT /api/invoices/:id/verify-payment` | L | Duyệt bill, thành `PAID` |
| `PUT /api/invoices/:id/reject-payment` | L | Từ chối bill kèm lý do |
| `PUT /api/invoices/:id/collect-cash` | L | Ghi nhận thu tiền mặt |
| `PUT /api/invoices/:id` | L | Sửa phí khác, hạn nộp, ghi chú của hóa đơn chưa trả |
| `PUT /api/invoices/:id/cancel` | L | Hủy hóa đơn chưa trả |
| `GET /api/invoices/:id/proof` | Đã đăng nhập | Ảnh biên lai, có kiểm quyền (không có đường tĩnh công khai) |
| `GET /api/invoices/:id/pdf` | Đã đăng nhập | Hóa đơn dạng PDF, có kiểm quyền, đúng tiếng Việt |

```http
POST /api/invoices/generate
Authorization: Bearer {token}

{ "roomId": 1, "month": 12, "year": 2026, "otherCharge": 50000, "note": "Phí sửa vòi nước", "dueDate": "2027-01-05" }
```

`stayedDays` tùy chọn: số ngày ở trong tháng, dùng để chia tiền phòng (không gửi thì tính từ ngày bắt đầu hợp đồng). `roomCharge`, `internetCharge`, `trashCharge` tùy chọn (không gửi thì lấy tiền thuê của hợp đồng và đơn giá trong Cài đặt); gửi `roomCharge` thì `stayedDays` bị bỏ qua. Hóa đơn trả về `stayedDays` khi tiền phòng được chia theo ngày, ngược lại là `null`; `otherCharge` mặc định 0; `dueDate` mặc định ngày 5 tháng sau. Phòng phải có hợp đồng đang ở, hợp đồng phải giao với tháng đó, tháng đó phải đã ghi điện nước. Đã có hóa đơn chưa hủy thì `409`. Trả `201`:

```json
{
  "message": "Phát hành hóa đơn thành công!",
  "invoice": {
    "id": 21, "contractId": 1, "roomId": 1, "month": 12, "year": 2026,
    "roomCharge": 3500000, "electricityUsage": 127, "electricityRate": 3500, "electricityCharge": 444500,
    "waterUsage": 6, "waterRate": 25000, "waterCharge": 150000,
    "internetCharge": 100000, "trashCharge": 30000, "otherCharge": 50000,
    "totalAmount": 4274500, "status": "UNPAID", "dueDate": "2027-01-05T00:00:00.000Z", "note": "Phí sửa vòi nước"
  }
}
```

Nếu cùng phòng, cùng tháng đã có hóa đơn chưa hủy của **hợp đồng khác** (khách cũ trả phòng, khách mới vào cùng tháng), hóa đơn mới có `electricityUsage`, `waterUsage`, `electricityCharge`, `waterCharge` bằng 0 và `note` tự thêm "Điện nước tháng này đã tính ở hợp đồng trước của phòng".

```http
POST /api/invoices/generate-bulk
{ "month": 12, "year": 2026 }
```

```json
{
  "message": "Đã lập 2 hóa đơn, bỏ qua 1 phòng.",
  "created": [{ "id": 22, "roomId": 3, "roomCode": "P201", "tenantName": "Lê Minh Ánh", "totalAmount": 4276500, "status": "UNPAID" }],
  "skipped": [{ "roomCode": "P301", "reason": "Chưa có chỉ số điện nước tháng 12/2026 của phòng P301. Vui lòng ghi chỉ số trước." }]
}
```

Trả `201` nếu lập được ít nhất một hóa đơn, `200` nếu không có hóa đơn nào. Phòng không lập được thì ghi lý do vào `skipped` rồi đi tiếp, không dừng cả đợt.

`POST /api/invoices/:id/submit-payment` dùng `multipart/form-data`: trường `proof` là ảnh biên lai (JPG, PNG hoặc WEBP, tối đa 5 MB, **không bắt buộc**), trường `paymentMethod` là `QR` (mặc định) hoặc `BANK_TRANSFER`. Chỉ nộp được hóa đơn `UNPAID`, `OVERDUE` của chính mình.

```bash
curl -X POST http://localhost:5000/api/invoices/6/submit-payment \
  -H "Authorization: Bearer {token}" \
  -F "paymentMethod=QR" -F "proof=@bill-chuyen-khoan.jpg"
```

`PUT /api/invoices/:id/reject-payment`: `{ "reason": "Số tiền trong bill không khớp" }`. `PUT /api/invoices/:id`: `{ "otherCharge": 100000, "dueDate": "2027-01-10", "note": "..." }`, mọi trường tùy chọn; chỉ sửa được hóa đơn `UNPAID`, `OVERDUE`. Các bước sai trạng thái đều trả `409` kèm câu nói rõ hóa đơn đang ở trạng thái nào.

### 2.7. Phản ánh

| API | Quyền | Mô tả |
|---|---|---|
| `GET /api/feedbacks` | Đã đăng nhập | Danh sách phản ánh kèm các lần trao đổi; lọc `?status=`, `?category=`, `?roomId=`. Khách chỉ thấy phản ánh của mình |
| `POST /api/feedbacks` | T | Khách gửi phản ánh về phòng **mình đang thuê** (phòng khác: `403`) |
| `PUT /api/feedbacks/:id/reply` | L | Chủ trọ phản hồi và/hoặc đổi trạng thái xử lý |
| `POST /api/feedbacks/:id/messages` | Đã đăng nhập | Thêm một lời nhắn vào cuộc trao đổi; khách chỉ nhắn được trong phản ánh của mình |

`POST /api/feedbacks`: `{ "roomId": 1, "title": "Hỏng vòi nước", "content": "Vòi bếp rỉ nước", "category": "REPAIR" }`; `category` thuộc `REPAIR` (mặc định), `NOISE`, `HYGIENE`, `BILLING`, `OTHER`. `PUT .../reply`: `{ "landlordReply": "Sáng mai thợ qua sửa", "status": "IN_PROGRESS" }`, cần ít nhất một trong hai; `status` thuộc `PENDING`, `IN_PROGRESS`, `RESOLVED`. `POST .../messages`: `{ "content": "..." }`.

### 2.8. Thông báo

| API | Quyền | Mô tả |
|---|---|---|
| `GET /api/notifications` | Đã đăng nhập | Hộp thư của người gọi: thông báo gửi riêng cho họ và thông báo chung cả khu, không gồm thông báo do chính họ gửi. `?limit=` từ 1 đến 100, mặc định 20 |
| `PUT /api/notifications/read-all` | Đã đăng nhập | Đánh dấu tất cả là đã đọc |
| `PUT /api/notifications/:id/read` | Đã đăng nhập | Đánh dấu một thông báo đã đọc; thông báo riêng của người khác coi như không có (`404`) |
| `POST /api/notifications` | L | Soạn thông báo gửi cả khu hoặc một người |
| `GET /api/notifications/sent` | L | Các thông báo chủ trọ **tự soạn** gần đây, kèm người nhận |

```json
// GET /api/notifications?limit=2 (khách)
{
  "unreadCount": 1,
  "notifications": [
    { "id": 2, "senderId": 1, "receiverId": 2, "title": "Hóa đơn tiền phòng tháng 12/2026", "type": "BILL", "source": "SYSTEM", "isRead": false }
  ]
}
```

`isRead` tính **theo người đang xem**: thông báo chung một khách đọc rồi thì khách khác vẫn thấy chưa đọc.

```http
POST /api/notifications
Authorization: Bearer {token}

{ "title": "Cắt nước chiều nay", "content": "Từ 14h đến 17h để sục bể nước.", "type": "ALERT" }
```

`type` thuộc `BILL`, `ANNOUNCEMENT` (mặc định), `ALERT`; không gửi `receiverId` là gửi **cả khu**, gửi `receiverId` là gửi riêng một người (không có người đó: `404`). Trả `201` `{ "message": "Gửi thông báo thành công!", "notification": {...} }`.

`GET /api/notifications/sent?limit=20` trả **mảng**, mới nhất trước. `receiver` là `null` khi thông báo gửi cả khu. Thông báo hệ thống tự sinh (hóa đơn mới, đã thu tiền, gia hạn, trả phòng, khách nộp bill...) có `source: "SYSTEM"` nên **không** nằm trong danh sách này:

```json
[
  {
    "id": 4, "senderId": 1, "receiverId": 4, "title": "Nhắc nộp tiền phòng quá hạn", "type": "ALERT", "source": "MANUAL",
    "createdAt": "2026-12-19T05:12:52.017Z",
    "receiver": { "id": 4, "fullName": "Phạm Tuấn Kiệt", "email": "tuan.kiet@gmail.com" }
  },
  {
    "id": 1, "senderId": 1, "receiverId": null, "title": "Thông báo bảo trì máy bơm nước", "type": "ANNOUNCEMENT", "source": "MANUAL",
    "receiver": null
  }
]
```

### 2.9. Cài đặt

| API | Quyền | Mô tả |
|---|---|---|
| `GET /api/settings` | Đã đăng nhập | Đơn giá và tài khoản ngân hàng (khách cần để chuyển tiền và đối chiếu hóa đơn) |
| `PUT /api/settings` | L | Sửa từng phần; trường không gửi giữ nguyên |

```json
// PUT /api/settings
{ "electricityRate": 4000, "waterRate": 30000, "bankAccountNo": "0388889999", "bankAccountName": "NGUYEN VAN CHU TRO" }
```

Các trường: `electricityRate`, `waterRate`, `internetRate`, `trashRate` (không âm), `bankId` (mã ngân hàng của VietQR, ví dụ `MB`), `bankName`, `bankAccountNo` (chỉ chữ số), `bankAccountName`. Trả `{ "message": "Đã lưu cài đặt. Hóa đơn đã lập không bị đổi.", "settings": {...} }`.

### 2.10. Chi phí

Toàn bộ nhóm này chỉ dành cho chủ trọ (L).

| API | Mô tả |
|---|---|
| `GET /api/expenses` | Danh sách, lọc `?month=`, `?year=`, `?category=`; mới nhất trước. Tháng tính theo giờ Việt Nam |
| `POST /api/expenses` | Ghi một khoản chi |
| `PUT /api/expenses/:id` | Sửa từng phần; `"roomId": null` là gỡ liên kết phòng |
| `DELETE /api/expenses/:id` | Xóa |

```json
// POST /api/expenses
{ "title": "Thay vòi nước P101", "category": "REPAIR", "amount": 250000, "spentAt": "2026-12-18", "roomId": 1, "note": "Thợ Hùng" }
```

`category` thuộc `REPAIR`, `UTILITY`, `SALARY`, `TAX`, `OTHER` (mặc định); `amount` lớn hơn 0; `roomId`, `note` tùy chọn. Trả `201` `{ "message": "Đã ghi khoản chi.", "expense": {...} }`.

### 2.11. Thống kê và báo cáo

Toàn bộ nhóm này chỉ dành cho chủ trọ (L). Các API này đều đồng bộ trạng thái quá hạn trước khi tính.

| API | Mô tả |
|---|---|
| `GET /api/stats/dashboard` | Tổng quan một tháng (`?month=&year=`, mặc định tháng này) |
| `GET /api/stats/revenue` | Doanh thu, chi phí, lợi nhuận 12 tháng của một năm (`?year=`) |
| `GET /api/stats/export` | Tải báo cáo năm dạng Excel `.xlsx` (`?year=`) |

```json
// GET /api/stats/dashboard, rút gọn
{
  "period": { "month": 12, "year": 2026 },
  "rooms": { "total": 7, "rented": 3, "vacant": 3, "maintenance": 1, "inactive": 0, "occupancyRate": 43 },
  "finance": {
    "totalInvoicedThisMonth": 4224500, "totalCollectedThisMonth": 0, "totalOutstandingDebt": 17372500,
    "totalExpensesThisMonth": 2530000, "profitThisMonth": -2530000,
    "expensesByCategory": { "SALARY": 1500000, "UTILITY": 345000, "REPAIR": 685000 }
  },
  "alerts": { "pendingApprovalsCount": 1, "pendingFeedbacksCount": 1, "overdueInvoicesCount": 2 },
  "roomsMissingReadings": [{ "roomId": 6, "roomCode": "P301", "tenantName": "Phạm Tuấn Kiệt" }],
  "expiringContracts": [{ "id": 1, "roomCode": "P101", "tenantName": "Trần Hoàng Nam", "status": "ACTIVE", "daysLeft": 20 }]
}
```

`GET /api/stats/revenue` trả mảng 12 phần tử, mỗi phần tử `{ label, month, year, roomRevenue, utilityRevenue, totalRevenue, unpaidAmount, expense, profit }`. Doanh thu tính theo **tháng của hóa đơn** và chỉ tính hóa đơn đã trả; hóa đơn chưa trả cộng vào `unpaidAmount`; hóa đơn đã hủy không tính.

`GET /api/stats/export` trả tệp `bao-cao-doanh-thu-<năm>.xlsx` gồm ba trang: doanh thu theo tháng, danh sách hóa đơn, danh sách chi phí.

## 3. Bảng quyền theo vai trò

| Nhóm | Công khai | Khách thuê | Chủ trọ |
|---|---|---|---|
| Đăng ký, đăng nhập, cấu hình | có | | |
| Hồ sơ cá nhân, đổi mật khẩu | | có | có |
| Phòng (xem) | | chỉ phòng mình thuê | tất cả |
| Phòng (thêm, sửa, xóa) | | | có |
| Khách thuê | | | có |
| Hợp đồng (xem) | | chỉ của mình | tất cả |
| Hợp đồng (lập, gia hạn, trả phòng, người ở cùng) | | | có |
| Điện nước (xem) | | phòng mình, từ kỳ mình thuê | tất cả |
| Điện nước (ghi, trạng thái theo tháng) | | | có |
| Hóa đơn (xem, PDF, ảnh biên lai) | | chỉ của mình, không thấy hóa đơn đã hủy | tất cả |
| Hóa đơn (nộp bill) | | có | |
| Hóa đơn (lập, duyệt, từ chối, thu tiền mặt, sửa, hủy) | | | có |
| Phản ánh | | gửi và trao đổi, chỉ của mình | xem tất cả, phản hồi |
| Thông báo (hộp thư, đã đọc) | | có | có |
| Thông báo (soạn, danh sách đã gửi) | | | có |
| Cài đặt (xem) | | có | có |
| Cài đặt (sửa), chi phí, thống kê, xuất Excel | | | có |
