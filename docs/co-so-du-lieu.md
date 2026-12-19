# Cơ sở dữ liệu

Hệ thống dùng **SQLite** qua **Prisma ORM**. Toàn bộ cấu trúc nằm ở một tệp: `server/prisma/schema.prisma`. Lịch sử thay đổi cấu trúc nằm ở `server/prisma/migrations/` và được commit lên git, nên máy nào chạy `npm run setup` cũng dựng ra đúng cùng một cơ sở dữ liệu.

Tài liệu này gồm: sơ đồ quan hệ, giải thích từng bảng, các ràng buộc quan trọng và danh sách migration.

## 1. Sơ đồ quan hệ

```mermaid
erDiagram
    User ||--o{ Contract : "đứng tên thuê"
    Room ||--o{ Contract : "được thuê"
    Contract ||--o{ ContractOccupant : "có người ở cùng"
    Room ||--o{ UtilityReading : "ghi điện nước mỗi tháng"
    Contract ||--o{ Invoice : "phát sinh hóa đơn"
    Room ||--o{ Invoice : "thuộc phòng"
    User ||--o{ Feedback : "gửi phản ánh"
    Room ||--o{ Feedback : "về phòng"
    Feedback ||--o{ FeedbackReply : "có trao đổi"
    User ||--o{ FeedbackReply : "viết"
    User ||--o{ Notification : "gửi (sender)"
    User |o--o{ Notification : "nhận (receiver, null là cả khu)"
    Notification ||--o{ NotificationRead : "được đọc bởi"
    User ||--o{ NotificationRead : "đã đọc"
    Room |o--o{ Expense : "chi phí gắn phòng (không bắt buộc)"

    User {
        int id PK
        string email UK
        string password "đã băm bcrypt"
        string fullName
        string role "LANDLORD hoặc TENANT"
        string phone
        string identityCard
    }
    Room {
        int id PK
        string roomCode UK "P101, P102..."
        int floor
        float area
        float basePrice
        string status "VACANT, RENTED, MAINTENANCE, INACTIVE"
        int maxOccupants
    }
    Contract {
        int id PK
        int roomId FK
        int tenantId FK
        date startDate
        date endDate
        float depositAmount
        float monthlyRent
        string status "ACTIVE, EXPIRED, TERMINATED"
        date terminatedAt
        float damageFee
        float depositRefund
        string settlementNote
    }
    ContractOccupant {
        int id PK
        int contractId FK
        string fullName
        string phone
        string identityCard
    }
    UtilityReading {
        int id PK
        int roomId FK
        int month
        int year
        float electricityOld
        float electricityNew
        float waterOld
        float waterNew
        bool meterReplaced
    }
    Invoice {
        int id PK
        int contractId FK
        int roomId FK
        int month
        int year
        float roomCharge
        int stayedDays
        float electricityUsage
        float electricityRate
        float electricityCharge
        float waterUsage
        float waterRate
        float waterCharge
        float internetCharge
        float trashCharge
        float otherCharge
        float totalAmount
        string status "UNPAID, PENDING_APPROVAL, PAID, OVERDUE, CANCELLED"
        date dueDate
        string paymentMethod "CASH, BANK_TRANSFER, QR, DEPOSIT"
        string paymentProofUrl "tên tệp ảnh biên lai"
        string rejectReason
        string note
    }
    Feedback {
        int id PK
        int userId FK
        int roomId FK
        string title
        string category "REPAIR, NOISE, HYGIENE, BILLING, OTHER"
        string status "PENDING, IN_PROGRESS, RESOLVED"
    }
    FeedbackReply {
        int id PK
        int feedbackId FK
        int userId FK
        string content
    }
    Notification {
        int id PK
        int senderId FK
        int receiverId FK "null là gửi cả khu"
        string title
        string type "BILL, ANNOUNCEMENT, ALERT"
        string source "MANUAL hoặc SYSTEM"
    }
    NotificationRead {
        int id PK
        int notificationId FK
        int userId FK
        date readAt
    }
    Expense {
        int id PK
        string title
        string category "REPAIR, UTILITY, SALARY, TAX, OTHER"
        float amount
        date spentAt
        int roomId FK "có thể null"
    }
    Setting {
        int id PK "luôn bằng 1"
        float electricityRate
        float waterRate
        float internetRate
        float trashRate
        string bankAccountNo
    }
```

Bảng `Setting` đứng riêng vì chỉ có đúng một dòng (`id = 1`) cho cả khu trọ, không nối với bảng nào.

## 2. Quy ước chung

| Việc | Cách làm | Vì sao |
|---|---|---|
| Tiền | `Float`, đơn vị đồng, đã làm tròn tới đồng khi tính | Tiền Việt không có đồng lẻ |
| Ngày thuần (ngày bắt đầu, kết thúc, hạn nộp) | Lưu ở 00:00 UTC của ngày đó | Không bị lệch ngày khi máy chủ đổi múi giờ |
| Mọi so sánh ngày | Tính theo **giờ Việt Nam (UTC+7)**, trong `server/src/lib/dates.js` | "Hết hạn nộp" nghĩa là hết ngày theo giờ Việt Nam |
| Trạng thái, vai trò, loại | Chuỗi chữ (`'UNPAID'`...), danh sách giá trị hợp lệ ở `server/src/lib/constants.js` | SQLite của Prisma không có kiểu enum thật; việc kiểm giá trị làm ở lớp kiểm tra dữ liệu (zod) |
| Xóa bản ghi cha | Các quan hệ tới phòng, hợp đồng, người dùng trong `Contract`, `Invoice`, `UtilityReading` đặt `onDelete: Restrict` | Không xóa dây chuyền làm mất lịch sử hóa đơn |

## 3. Giải thích từng bảng

### User (người dùng)

Cả chủ trọ lẫn khách thuê nằm chung một bảng, phân biệt bằng `role`.

- `role = LANDLORD`: chủ trọ. Chỉ có tài khoản do dữ liệu mẫu tạo sẵn (một khu trọ, một chủ trọ). Đăng ký công khai luôn ra `TENANT`.
- `password`: mật khẩu đã băm bằng bcrypt, không bao giờ trả ra ngoài API.
- `identityCard`: CCCD, chỉ chủ trọ và chính khách đó xem được.

### Room (phòng)

- `roomCode` duy nhất (P101, P102...).
- `status`: `VACANT` (còn trống), `RENTED` (đang thuê), `MAINTENANCE` (bảo trì), `INACTIVE` (ngừng sử dụng, không tính vào tỷ lệ lấp đầy).
- `RENTED` **chỉ do hợp đồng đặt**: lập hợp đồng thì phòng thành `RENTED`, thanh lý thì về `VACANT`. Chủ trọ không đổi tay được trạng thái của phòng đang có người ở.
- `maxOccupants`: số người tối đa, tính cả người đứng tên hợp đồng.
- Phòng đã có hợp đồng, hóa đơn, điện nước hoặc phản ánh thì không xóa được, chỉ chuyển sang `INACTIVE`.

### Contract (hợp đồng thuê)

- Một hợp đồng nối **một khách** với **một phòng** trong khoảng `startDate` đến `endDate`.
- `status`: `ACTIVE` (hiệu lực), `EXPIRED` (quá ngày kết thúc nhưng khách vẫn ở), `TERMINATED` (đã trả phòng).
- Hợp đồng "đang ở" là `ACTIVE` **hoặc** `EXPIRED`; hằng số dùng chung là `LIVE_CONTRACT_STATUSES`.
- `depositAmount`: tiền cọc. `monthlyRent`: giá thuê thỏa thuận (có thể khác `Room.basePrice`).
- Bốn cột cuối chỉ có giá trị sau khi trả phòng: `terminatedAt` (lúc trả), `damageFee` (tiền bồi thường hư hỏng), `depositRefund` (tiền cọc hoàn lại), `settlementNote` (ghi chú quyết toán).
- Một khách có thể đứng tên nhiều hợp đồng ở nhiều phòng cùng lúc.

### ContractOccupant (người ở cùng)

Những người ở chung phòng, **không tính người đứng tên**. Xóa hợp đồng thì xóa luôn (`Cascade`). Tổng số người (người ở cùng cộng 1 người đứng tên) không vượt `Room.maxOccupants`.

### UtilityReading (chỉ số điện nước)

Mỗi phòng mỗi tháng đúng một dòng: `@@unique([roomId, month, year])`.

- `electricityOld`, `electricityNew` (kWh), `waterOld`, `waterNew` (m³).
- Số cũ do máy chủ lấy từ số mới của kỳ ngay trước; người dùng chỉ được nhập số cũ ở kỳ đầu tiên của phòng hoặc khi `meterReplaced = true` (thay đồng hồ, số bắt đầu lại).
- Số của một tháng đã có hóa đơn thì bị khóa, không sửa được.

### Invoice (hóa đơn)

Mỗi hợp đồng mỗi tháng đúng một hóa đơn: `@@unique([contractId, month, year])`. Hủy rồi lập lại thì dùng lại chính dòng đó.

- Các khoản: `roomCharge` (tiền phòng), `electricityCharge`, `waterCharge`, `internetCharge`, `trashCharge`, `otherCharge` (phí khác). `totalAmount` là tổng sáu khoản.
- `stayedDays`: số ngày ở khi tiền phòng được chia theo ngày. Để trống khi tính đủ tháng hoặc chủ trọ nhập tay tiền phòng.
- **Chụp lại lúc lập**: `electricityUsage`, `waterUsage` (số tiêu thụ) và `electricityRate`, `waterRate` (đơn giá). Sau này đổi đơn giá ở trang Cài đặt thì hóa đơn cũ không bị đổi.
- `status`: `UNPAID` (chưa trả), `PENDING_APPROVAL` (khách đã nộp bill, chờ duyệt), `PAID` (đã trả), `OVERDUE` (quá hạn), `CANCELLED` (đã hủy). Sơ đồ chuyển trạng thái ở [nghiep-vu.md](nghiep-vu.md).
- `paymentMethod`: `CASH` (tiền mặt), `BANK_TRANSFER`, `QR`, `DEPOSIT` (trừ vào cọc khi trả phòng). Để trống khi chưa trả.
- `paymentProofUrl`: **tên tệp** ảnh biên lai trong thư mục lưu ảnh, không phải đường dẫn công khai. Ảnh chỉ lấy được qua `GET /api/invoices/:id/proof` sau khi kiểm quyền.
- `rejectReason`: lý do chủ trọ từ chối bill. `note`: ghi chú (kể cả câu tự thêm khi điện nước đã tính ở hợp đồng trước).
- `roomId` có cả ở đây dù đã suy ra được từ hợp đồng, để tra hóa đơn theo phòng và theo kỳ cho nhanh.

### Feedback và FeedbackReply (phản ánh)

Khách gửi phản ánh về phòng mình đang thuê (hỏng hóc, ồn ào, vệ sinh, hóa đơn). Chủ trọ và khách trao đổi qua các dòng `FeedbackReply`. Xóa phòng hoặc người dùng thì xóa phản ánh (`Cascade`), nhưng phòng đã có phản ánh thì vốn đã không xóa được.

### Notification và NotificationRead (thông báo)

- `Notification.receiverId = null` nghĩa là gửi **cả khu trọ**.
- `source`: `MANUAL` là chủ trọ tự soạn trong màn hình thông báo; `SYSTEM` là hệ thống tự sinh khi lập hóa đơn, thu tiền, gia hạn, trả phòng, khách nộp bill... Cột này giúp `GET /api/notifications/sent` chỉ hiện thông báo tự soạn.
- Trạng thái đã đọc lưu **riêng từng người** ở `NotificationRead`: một thông báo chung, khách A đọc rồi thì khách B vẫn thấy chưa đọc. Cặp (`notificationId`, `userId`) là duy nhất.

### Setting (cài đặt chung)

Một dòng duy nhất, `id = 1`: đơn giá điện, nước, internet, rác và tài khoản ngân hàng (dùng sinh mã VietQR). Lần đầu chưa có dòng thì lấy giá trị ban đầu từ biến môi trường (`ELECTRICITY_RATE`...), sau đó chủ trọ sửa trong trang Cài đặt.

### Expense (chi phí)

Khoản chi của chủ trọ (sửa chữa, điện nước chung, lương, thuế, khác) để tính lợi nhuận. Có thể gắn với một phòng; xóa phòng thì chỉ gỡ liên kết (`SetNull`), khoản chi vẫn còn.

## 4. Chỉ mục và ràng buộc duy nhất

| Bảng | Ràng buộc | Mục đích |
|---|---|---|
| `User` | `email` duy nhất | Không trùng tài khoản |
| `Room` | `roomCode` duy nhất | Không trùng mã phòng |
| `UtilityReading` | (`roomId`, `month`, `year`) duy nhất | Mỗi phòng mỗi tháng một lần ghi số |
| `Invoice` | (`contractId`, `month`, `year`) duy nhất | Bấm lập hóa đơn nhiều lần cùng lúc vẫn chỉ ra một hóa đơn |
| `NotificationRead` | (`notificationId`, `userId`) duy nhất | Mỗi người đọc một thông báo một lần |
| `Contract` | chỉ mục (`roomId`, `status`), (`tenantId`) | Tìm hợp đồng đang ở của phòng, của khách |
| `Invoice` | chỉ mục (`status`, `dueDate`) | Quét hóa đơn quá hạn |

## 5. Lịch sử migration

| Thư mục trong `server/prisma/migrations` | Nội dung |
|---|---|
| `20261219000000_init` | Tám bảng ban đầu: người dùng, phòng, hợp đồng, điện nước, hóa đơn, phản ánh, trả lời phản ánh, thông báo |
| `20261219010000_business_rules_schema` | Thêm `ContractOccupant`, `NotificationRead`, `Setting`, `Expense`; thêm cột quyết toán cho hợp đồng, cột chụp số tiêu thụ và đơn giá cho hóa đơn; ràng buộc duy nhất cho hóa đơn và điện nước; bỏ cột `Notification.isRead` (đã đọc lưu riêng từng người) |
| `20261219120000_notification_source` | Thêm cột `Notification.source` (`MANUAL` hoặc `SYSTEM`, mặc định `SYSTEM`) |
| `20261219140000_invoice_stayed_days` | Thêm cột `Invoice.stayedDays` để lưu số ngày ở khi tiền phòng tính theo ngày |

Các lệnh liên quan (chạy ở thư mục gốc):

```bash
npm run setup       # lần đầu: cài thư viện, tạo .env, áp migration, nạp dữ liệu mẫu
npm run db:migrate  # sau khi sửa schema.prisma: tạo migration mới
npm run db:reset    # XÓA hết dữ liệu, dựng lại từ migration, nạp lại dữ liệu mẫu
npm run db:studio   # xem dữ liệu bằng giao diện web của Prisma
```

Khi chạy thật (`NODE_ENV=production`), máy chủ tự áp các migration chưa áp lúc khởi động; xem [trien-khai.md](trien-khai.md).

## 6. Dữ liệu mẫu

`server/prisma/seed.js` nạp: một chủ trọ, bốn khách thuê, bảy phòng, ba hợp đồng đang hiệu lực, hóa đơn và điện nước sáu tháng gần nhất, khoản chi, phản ánh, thông báo. Mọi ngày tính theo **ngày chạy seed**, nên lúc nào nạp thì Dashboard cũng có số. Seed chỉ nạp khi cơ sở dữ liệu còn trống; thêm `--force` để xóa hết rồi nạp lại.
