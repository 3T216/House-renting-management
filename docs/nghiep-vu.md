# Nghiệp vụ

Tài liệu này giải thích hệ thống làm việc ra sao: ai làm được gì, một hóa đơn và một hợp đồng đi qua những trạng thái nào, tiền điện nước tính thế nào, và khi khách trả phòng thì quyết toán ra sao. Mọi quy tắc dưới đây đã được viết thành test tự động (`npm test`) và khớp với mã trong `server/src`.

## 1. Ai làm được gì (sơ đồ ca sử dụng)

Có hai vai trò: **Chủ trọ** (một khu trọ, một chủ trọ, tài khoản tạo sẵn) và **Khách thuê** (tự đăng ký hoặc do chủ trọ tạo). Ngoài ra **hệ thống** tự làm vài việc theo thời gian.

```mermaid
flowchart LR
    Guest(["Người chưa đăng nhập"])
    Tenant(["Khách thuê"])
    Landlord(["Chủ trọ"])
    Clock(["Hệ thống tự chạy<br/>khi khởi động và mỗi giờ"])

    subgraph UC["Hệ thống quản lý nhà trọ"]
        direction TB
        UC1(["Đăng ký tài khoản khách thuê"])
        UC2(["Đăng nhập, đổi thông tin, đổi mật khẩu"])

        T1(["Xem phòng đang thuê, hợp đồng"])
        T2(["Xem chỉ số điện nước từ kỳ mình thuê"])
        T3(["Xem hóa đơn, tải PDF"])
        T4(["Nộp bill chuyển khoản, quét mã VietQR, kèm ảnh biên lai"])
        T5(["Gửi phản ánh, trao đổi với chủ trọ"])
        T6(["Đọc thông báo"])

        L1(["Quản lý phòng"])
        L2(["Quản lý khách thuê: tạo tài khoản, đặt lại mật khẩu"])
        L3(["Lập hợp đồng, gia hạn, sửa người ở cùng"])
        L4(["Quyết toán, trả phòng"])
        L5(["Ghi chỉ số điện nước"])
        L6(["Lập hóa đơn lẻ hoặc hàng loạt"])
        L7(["Duyệt hoặc từ chối bill, thu tiền mặt"])
        L8(["Sửa phí khác, hủy hóa đơn chưa trả"])
        L9(["Xử lý phản ánh"])
        L10(["Soạn thông báo, xem thông báo đã gửi"])
        L11(["Ghi chi phí"])
        L12(["Cài đặt đơn giá, tài khoản ngân hàng"])
        L13(["Xem thống kê, xuất báo cáo Excel"])

        S1(["Chuyển hóa đơn sang Quá hạn"])
        S2(["Chuyển hợp đồng sang Hết hạn"])
        S3(["Sinh thông báo hệ thống"])
    end

    Guest --- UC1
    Guest --- UC2
    Tenant --- UC2
    Landlord --- UC2

    Tenant --- T1
    Tenant --- T2
    Tenant --- T3
    Tenant --- T4
    Tenant --- T5
    Tenant --- T6

    Landlord --- L1
    Landlord --- L2
    Landlord --- L3
    Landlord --- L4
    Landlord --- L5
    Landlord --- L6
    Landlord --- L7
    Landlord --- L8
    Landlord --- L9
    Landlord --- L10
    Landlord --- L11
    Landlord --- L12
    Landlord --- L13

    Clock --- S1
    Clock --- S2
    L6 -.->|"gửi thông báo"| S3
    T4 -.->|"báo chủ trọ"| S3
```

Quyền xem dữ liệu của khách rất chặt: khách chỉ thấy phòng, hợp đồng, hóa đơn, phản ánh **của chính mình**, và số điện nước **từ tháng bắt đầu thuê trở đi** (không thấy số của người thuê trước). Hợp đồng đã trả phòng thì khách không còn xem phòng đó nữa.

## 2. Vòng đời hợp đồng

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Chủ trọ lập hợp đồng<br/>(phòng VACANT thành RENTED)
    ACTIVE --> ACTIVE : Gia hạn (ngày kết thúc mới sau ngày cũ)
    ACTIVE --> EXPIRED : Quá ngày kết thúc<br/>(hệ thống tự chuyển)
    EXPIRED --> ACTIVE : Gia hạn
    ACTIVE --> TERMINATED : Trả phòng, quyết toán
    EXPIRED --> TERMINATED : Trả phòng, quyết toán
    TERMINATED --> [*]

    note right of EXPIRED
        Khách vẫn đang ở, phòng vẫn RENTED
        cho tới khi gia hạn hoặc trả phòng.
        Hóa đơn vẫn lập được cho các tháng
        còn nằm trong thời hạn hợp đồng.
    end note
```

Điều kiện lập hợp đồng: phòng phải đang `VACANT` (phòng bảo trì, ngừng sử dụng hay đang có người thì bị từ chối), người đứng tên phải là tài khoản Khách thuê, `endDate` sau `startDate`, tiền thuê lớn hơn 0, tiền cọc không âm, tổng số người (kể cả người đứng tên) không vượt `maxOccupants` của phòng. Hai hợp đồng lập cùng lúc cho một phòng thì chỉ một cái thành công.

Trạng thái phòng đi theo hợp đồng:

```mermaid
stateDiagram-v2
    [*] --> VACANT : Thêm phòng mới
    VACANT --> RENTED : Lập hợp đồng
    RENTED --> VACANT : Trả phòng (thanh lý hợp đồng)
    VACANT --> MAINTENANCE : Chủ trọ đổi tay
    MAINTENANCE --> VACANT : Chủ trọ đổi tay
    VACANT --> INACTIVE : Ngừng sử dụng
    MAINTENANCE --> INACTIVE : Ngừng sử dụng
    INACTIVE --> VACANT : Dùng lại
```

Chủ trọ đổi tay qua lại giữa ba trạng thái `VACANT`, `MAINTENANCE`, `INACTIVE`. `RENTED` chỉ do hợp đồng đặt, nên phòng còn người ở không đổi tay được, và phòng trống cũng không tự gán thành "Đã thuê" được.

## 3. Vòng đời hóa đơn

```mermaid
stateDiagram-v2
    [*] --> UNPAID : Lập hóa đơn (lẻ hoặc hàng loạt)
    UNPAID --> OVERDUE : Hết ngày hạn nộp theo giờ Việt Nam
    UNPAID --> PENDING_APPROVAL : Khách nộp bill
    OVERDUE --> PENDING_APPROVAL : Khách nộp bill
    PENDING_APPROVAL --> PAID : Chủ trọ duyệt
    PENDING_APPROVAL --> UNPAID : Chủ trọ từ chối, kèm lý do<br/>(còn trong hạn)
    PENDING_APPROVAL --> OVERDUE : Chủ trọ từ chối, kèm lý do<br/>(đã quá hạn)
    UNPAID --> PAID : Chủ trọ thu tiền mặt
    OVERDUE --> PAID : Chủ trọ thu tiền mặt
    PENDING_APPROVAL --> PAID : Chủ trọ thu tiền mặt
    UNPAID --> PAID : Trả phòng, trừ vào cọc
    OVERDUE --> PAID : Trả phòng, trừ vào cọc
    UNPAID --> CANCELLED : Hủy
    OVERDUE --> CANCELLED : Hủy
    CANCELLED --> UNPAID : Lập lại (dùng lại đúng dòng cũ)
    PAID --> [*]
```

Bảng các bước cho phép (bước nào khác trả `409`):

| Từ | Sang | Ai làm | API |
|---|---|---|---|
| `UNPAID`, `OVERDUE` | `PENDING_APPROVAL` | Khách | `POST /api/invoices/:id/submit-payment` |
| `PENDING_APPROVAL` | `PAID` | Chủ trọ | `PUT /api/invoices/:id/verify-payment` |
| `PENDING_APPROVAL` | `UNPAID` hoặc `OVERDUE` | Chủ trọ | `PUT /api/invoices/:id/reject-payment` |
| `UNPAID`, `OVERDUE`, `PENDING_APPROVAL` | `PAID` (tiền mặt) | Chủ trọ | `PUT /api/invoices/:id/collect-cash` |
| `UNPAID`, `OVERDUE` | `PAID` (trừ cọc) | Chủ trọ, khi trả phòng | `PUT /api/contracts/:id/terminate` |
| `UNPAID`, `OVERDUE` | `CANCELLED` | Chủ trọ | `PUT /api/invoices/:id/cancel` |
| `UNPAID`, `OVERDUE` | vẫn chưa trả, sửa `otherCharge`, `dueDate`, `note` (đổi hạn nộp thì tính lại `UNPAID` hoặc `OVERDUE` theo hạn mới) | Chủ trọ | `PUT /api/invoices/:id` |
| `CANCELLED` | `UNPAID` | Chủ trọ | `POST /api/invoices/generate` lại cho cùng phòng, cùng tháng |
| `UNPAID` | `OVERDUE` | Hệ thống | `syncStatuses()` |

Những điểm cần nhớ khi thuyết trình:

- **Chuyển trạng thái có kèm điều kiện trạng thái cũ ngay trong câu lệnh cập nhật.** Hai người bấm cùng lúc vào một hóa đơn thì chỉ một lượt thành công, lượt kia nhận `409`.
- **Quá hạn tự động.** Hàm `syncStatuses()` (`server/src/services/statuses.js`) chạy lúc khởi động, mỗi giờ, và trước các API danh sách hoặc thống kê. Hóa đơn `UNPAID` có `dueDate` trước ngày hôm nay (giờ Việt Nam) thì thành `OVERDUE`. Hóa đơn đã trả hoặc đang chờ duyệt thì không bao giờ thành quá hạn. Hạn nộp mặc định là ngày 5 của tháng kế tiếp.
- **Từ chối bill** xóa ảnh biên lai và hình thức khách đã khai, để khách nộp lại bill đúng.
- **Khách không thấy hóa đơn đã hủy** (trả `404`), chủ trọ thì thấy.
- **Ảnh biên lai là tùy chọn.** Chỉ nhận tệp tải lên (JPG, PNG, WEBP, tối đa 5 MB), máy chủ kiểm nội dung thật của tệp chứ không tin đuôi tệp. Link ảnh gửi trong yêu cầu bị bỏ qua.

## 4. Một tháng của một phòng, từ đầu tới cuối

```mermaid
sequenceDiagram
    autonumber
    actor L as Chủ trọ
    participant S as Hệ thống
    actor K as Khách thuê

    L->>S: Ghi chỉ số điện nước tháng này (POST /api/utilities/record)
    S-->>L: Số cũ lấy từ tháng trước, trả về số tiêu thụ
    L->>S: Lập hóa đơn (POST /api/invoices/generate hoặc generate-bulk)
    S->>S: Chụp lại số tiêu thụ và đơn giá, tính tổng tiền
    S-->>K: Thông báo "Hóa đơn tiền nhà tháng ..."
    K->>S: Xem hóa đơn, tải PDF, quét mã VietQR
    K->>S: Nộp bill kèm ảnh biên lai (submit-payment)
    S-->>L: Thông báo "Khách đã gửi xác nhận nộp tiền"
    alt Bill đúng
        L->>S: Duyệt (verify-payment)
        S-->>K: Thông báo "Thanh toán thành công"
    else Bill sai
        L->>S: Từ chối kèm lý do (reject-payment)
        S-->>K: Thông báo "Bill chưa được chấp nhận"
        K->>S: Nộp lại bill đúng
    end
```

Khách trả tiền mặt thì chủ trọ bấm `collect-cash` là xong, không cần khách nộp bill.

## 5. Quy tắc điện nước

Điện nước là phần dễ sai nhất của một nhà trọ, nên có nhiều ràng buộc.

**Ghi chỉ số** (`POST /api/utilities/record`):

1. Mỗi phòng mỗi tháng **một** lần ghi (ràng buộc duy nhất trong cơ sở dữ liệu).
2. **Số cũ do máy chủ lấy** từ số mới của kỳ ngay trước, không tin số cũ gửi lên. Chỉ nhận số cũ từ người dùng khi phòng chưa có kỳ nào, hoặc khi đánh dấu `meterReplaced` (thay đồng hồ, số bắt đầu lại).
3. Số mới không được nhỏ hơn số cũ.
4. Chỉ ghi được tới tháng hiện tại (không ghi trước tháng tương lai), và chỉ cho phòng đang có người ở.
5. Chỉ sửa được **kỳ ghi gần nhất** của phòng, và không ghi chen một kỳ cũ vào giữa, vì số cũ của kỳ sau chính là số mới của kỳ này.
6. Kỳ nào đã có hóa đơn chưa hủy thì **khóa sửa số**. Muốn sửa thì hủy hóa đơn trước.

**Tính tiền** (hàm thuần `server/src/services/billing.js`, test từng con số):

```text
tiền điện  = số kWh tiêu thụ  x đơn giá điện    (làm tròn tới đồng)
tiền nước  = số m3 tiêu thụ   x đơn giá nước    (làm tròn tới đồng)
tổng tiền  = tiền phòng + tiền điện + tiền nước + internet + rác + phí khác
```

Ví dụ: số điện từ 1.772 lên 1.899 (127 kWh), đơn giá 3.500 đ thì tiền điện là 444.500 đ. Số nước từ 80 lên 86 (6 m³), đơn giá 25.000 đ thì tiền nước là 150.000 đ. Cộng tiền phòng 3.500.000 đ, internet 100.000 đ, rác 30.000 đ ra tổng **4.224.500 đ**.

**Chụp lại lúc lập.** Hóa đơn lưu cả số tiêu thụ lẫn đơn giá tại thời điểm lập. Đổi đơn giá ở trang Cài đặt không làm đổi hóa đơn đã lập; hóa đơn lập (hoặc lập lại) sau đó mới dùng đơn giá mới.

**Hóa đơn kỳ nào thì hợp đồng phải có ngày thuê giao với tháng đó.** Hợp đồng kết thúc trước tháng ấy hoặc bắt đầu sau tháng ấy thì không lập được.

### Khách cũ trả phòng, khách mới vào trong cùng một tháng

Điện nước đo theo **phòng** và theo **tháng** (một lần ghi số cho cả tháng), nhưng hóa đơn thì theo **hợp đồng**. Nếu khách cũ đã có hóa đơn tháng M, trả phòng, rồi khách mới vào ngay trong tháng M thì hai hóa đơn cùng dựa vào một lần ghi số. Không xử lý thì lượng điện nước của cả tháng bị tính hai lần.

Quy tắc: nếu phòng đó, kỳ đó đã có **hóa đơn chưa hủy của hợp đồng khác**, thì hóa đơn lập sau có lượng điện và nước bằng 0 và tự thêm ghi chú:

> Điện nước tháng này đã tính ở hợp đồng trước của phòng

Phần điện nước dùng sau lần ghi số đó sẽ nằm trong kỳ kế tiếp (số cũ của kỳ sau chính là số mới của kỳ này).

```mermaid
flowchart TD
    A["Lập hóa đơn tháng M cho hợp đồng B"] --> B{"Phòng này, tháng M<br/>đã có hóa đơn chưa hủy<br/>của hợp đồng khác?"}
    B -- "Không" --> C["Tính điện nước theo<br/>số mới trừ số cũ"]
    B -- "Có (khách cũ đã được tính)" --> D["Điện nước bằng 0<br/>tự thêm ghi chú"]
    C --> E["Hóa đơn: tiền phòng + điện nước + dịch vụ"]
    D --> F["Hóa đơn: chỉ tiền phòng + dịch vụ"]
```

Áp dụng cho cả lập lẻ, lập hàng loạt và lập lại hóa đơn đã hủy. Một số hệ quả:

- **PDF**: dòng tiền điện và tiền nước ghi "Đã tính ở hợp đồng trước của phòng" thay vì dòng "0 kWh" kèm chỉ số cũ, mới của cả tháng (dễ hiểu nhầm là công tơ không chạy). Chi tiết hóa đơn từ API có thêm `usageCarried: true` để giao diện cũng hiển thị được như vậy.
- **Hủy hóa đơn**: hóa đơn khách cũ còn đang giữ điện nước của kỳ mà hóa đơn của khách mới đã dựa vào thì **không hủy được** (`409`), để lượng điện nước không biến mất khỏi sổ. Muốn hủy thì hủy hóa đơn của khách mới trước. Trên thực tế hóa đơn khách cũ đã được thu hoặc cấn trừ cọc khi trả phòng nên vốn không hủy được.
- **Hủy hóa đơn khách cũ trước khi khách mới được lập**: lúc đó không còn hóa đơn nào giữ điện nước của kỳ, nên hóa đơn khách mới tính đủ.
- **Trạng thái điện nước theo tháng** (`GET /api/utilities/status`): cột "đã có hóa đơn" xét theo hợp đồng đang ở, nên khách mới chưa có hóa đơn thì hiện chưa có, dù khách cũ đã có.

### Tiền phòng khi ở không trọn tháng

```text
tiền phòng = tiền thuê × số ngày ở / số ngày của tháng, làm tròn tới nghìn đồng
```

- **Tháng đầu**: khách vào giữa tháng thì hệ thống tự tính từ ngày bắt đầu hợp đồng, kể cả ngày vào. Áp cho cả lập lẻ và lập hàng loạt.
- **Tháng cuối**: hệ thống không biết trước ngày khách đi, nên khi lập hóa đơn lẻ chủ trọ nhập **Số ngày ở trong tháng**.
- **Nhập thẳng tiền phòng** thì dùng đúng số đó, không chia theo ngày.
- **Hợp đồng hết hạn mà khách chưa trả phòng** thì khách vẫn đang ở, nên vẫn tính đủ tháng.

Ví dụ: tiền thuê 3.500.000 đ, khách vào ngày 19/12. Số ngày ở là 13, tiền phòng = 3.500.000 × 13 / 31 = 1.467.742, làm tròn thành **1.468.000 đ**.

Internet và rác là khoản cố định theo tháng, không chia theo ngày.

## 6. Trả phòng và quyết toán

Khách trả phòng thì chủ trọ thanh lý hợp đồng. Xem trước bằng `GET /api/contracts/:id/settlement`, chốt bằng `PUT /api/contracts/:id/terminate`.

```text
nợ        = tổng các hóa đơn chưa trả (UNPAID, OVERDUE)
cấn trừ   = nợ + tiền bồi thường hư hỏng (damageFee)
hoàn lại  = max(0, tiền cọc - cấn trừ)
còn thiếu = max(0, cấn trừ - tiền cọc)
```

```mermaid
flowchart TD
    A["Chủ trọ bấm trả phòng"] --> B{"Còn hóa đơn<br/>PENDING_APPROVAL?"}
    B -- "Có" --> B1["409: duyệt hoặc từ chối<br/>các bill đó trước"]
    B -- "Không" --> C{"Tiền cọc đủ<br/>để cấn trừ?"}
    C -- "Đủ" --> D["Hoàn lại phần dư cho khách"]
    C -- "Thiếu" --> E{"Chủ trọ xác nhận<br/>đã thu phần còn thiếu?"}
    E -- "Chưa" --> E1["409 kèm số tiền còn thiếu"]
    E -- "Rồi" --> D2["Kết thúc, hoàn lại 0 đồng"]
    D --> F["Hóa đơn nợ chuyển PAID, hình thức DEPOSIT<br/>Hợp đồng thành TERMINATED<br/>Phòng về VACANT<br/>Thông báo cho khách"]
    D2 --> F
```

Ví dụ 1, cọc đủ: cọc 3.000.000 đ, nợ 1.500.000 đ, bồi thường 500.000 đ. Cấn trừ 2.000.000 đ, **hoàn lại 1.000.000 đ**.

Ví dụ 2, cọc thiếu: cọc 1.000.000 đ, nợ 2.500.000 đ, bồi thường 500.000 đ. Cấn trừ 3.000.000 đ, **còn thiếu 2.000.000 đ**. Chủ trọ thu thêm 2.000.000 đ của khách ngoài hệ thống, rồi xác nhận đã thu (`collectedRemaining: true` trong yêu cầu) thì mới kết thúc được; lúc đó hoàn lại 0 đồng.

Sau khi trả phòng, hợp đồng lưu `terminatedAt`, `damageFee`, `depositRefund`, `settlementNote`. Hợp đồng đã kết thúc thì không gia hạn, không quyết toán lại, không sửa người ở cùng được (`409`). Khách trả phòng rồi có thể thuê lại cùng phòng bằng một hợp đồng mới; khi đó khách chỉ thấy số điện nước từ kỳ của hợp đồng mới.

## 7. Các quy tắc khác

| Quy tắc | Nội dung |
|---|---|
| Mật khẩu | Tối thiểu 6 ký tự, lưu băm bcrypt |
| Đăng nhập sai | Quá 10 lần sai trong 15 phút theo cặp (địa chỉ IP, email) thì bị chặn, trả `429` |
| Phiên đăng nhập | JWT sống 7 ngày; vai trò đọc từ cơ sở dữ liệu mỗi lần gọi, nên đổi vai trò hay xóa tài khoản có hiệu lực ngay |
| Phiên hỏng hoặc hết hạn | Trả `401` để giao diện tự đưa về trang đăng nhập |
| Phản ánh | Khách chỉ gửi được cho phòng mình đang thuê |
| Thông báo | Trạng thái đã đọc lưu riêng từng người; thông báo riêng của người khác coi như không tồn tại |
| Xóa phòng | Chỉ khi phòng chưa có hợp đồng, hóa đơn, điện nước, phản ánh; có rồi thì chuyển sang "Ngừng sử dụng" |
| Số liệu thống kê | Doanh thu tính theo **tháng của hóa đơn** (không phải ngày thu tiền); chi phí tính theo ngày chi; lợi nhuận = doanh thu đã thu trừ chi phí |
| Hợp đồng sắp hết hạn | Dashboard cảnh báo hợp đồng còn tối đa 30 ngày, kèm hợp đồng đã quá hạn mà khách vẫn ở |
| Dashboard khi chọn tháng cũ | Doanh thu, chi phí, lợi nhuận và danh sách phòng chưa ghi điện nước theo **tháng đã chọn**. Số phòng đang thuê, tỷ lệ lấp đầy, tổng nợ (hóa đơn chưa nộp, quá hạn và chờ duyệt) và hợp đồng sắp hết hạn luôn là số của **hôm nay**, vì hệ thống không lưu trạng thái phòng của các tháng trước. Giao diện có ghi chú nói rõ điều này |

## 8. Những chỗ hệ thống chưa làm (nói thẳng khi thuyết trình)

- **Không tự biết ngày khách sắp trả phòng.** Tháng đầu tự tính theo ngày vào, còn tháng cuối chủ trọ phải nhập số ngày ở khi lập hóa đơn.
- **Hóa đơn tháng cuối của khách cũ không tự lập sau khi trả phòng.** Hóa đơn chỉ lập được cho hợp đồng đang ở, nên nếu khách trả phòng giữa tháng, chủ trọ cần ghi số điện nước và lập hóa đơn **trước khi** bấm trả phòng. Nếu quên, phần điện nước đó sẽ dồn vào hóa đơn của khách vào sau.
- **Một khu trọ, một chủ trọ.** Muốn nhiều chủ trọ dùng chung phải gắn chủ sở hữu cho mọi bảng, việc lớn hơn nhiều.
- **Thanh toán chỉ ghi nhận, không nối cổng thanh toán.** Mã VietQR chỉ sinh sẵn số tiền và nội dung chuyển khoản; chủ trọ tự đối chiếu và duyệt.
