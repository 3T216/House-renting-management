# Chạy trên máy cá nhân

Tài liệu này dành cho người chưa từng chạy một dự án web trên máy mình.
Làm lần lượt từng bước, mỗi bước có ghi rõ thấy gì là đúng.
Lần đầu mất khoảng 10 đến 15 phút, phần lớn là chờ tải thư viện.
Cuối tài liệu có bảng sự cố thường gặp và mục ghi rõ điều gì đã thử trên máy thật, điều gì chưa.

Muốn đưa hệ thống lên mạng cho người khác dùng thì đọc [`trien-khai.md`](trien-khai.md) sau khi đã chạy được ở đây.

Mục lục:

1. [Chuẩn bị](#1-chuẩn-bị)
2. [Tải mã và cài đặt](#2-tải-mã-và-cài-đặt)
3. [Chạy và đăng nhập](#3-chạy-và-đăng-nhập)
4. [Mã nguồn nằm ở đâu, một yêu cầu đi qua những đâu](#4-mã-nguồn-nằm-ở-đâu-một-yêu-cầu-đi-qua-những-đâu)
5. [Các lệnh npm](#5-các-lệnh-npm)
6. [Tệp `server/.env`](#6-tệp-serverenv)
7. [Xem trên điện thoại cùng Wi-Fi](#7-xem-trên-điện-thoại-cùng-wi-fi)
8. [Cập nhật khi có mã mới](#8-cập-nhật-khi-có-mã-mới)
9. [Xem dữ liệu bằng Prisma Studio](#9-xem-dữ-liệu-bằng-prisma-studio)
10. [Chạy kiểm thử](#10-chạy-kiểm-thử)
11. [Chạy thử bản production trên máy](#11-chạy-thử-bản-production-trên-máy)
12. [Chạy bằng Docker](#12-chạy-bằng-docker)
13. [Sự cố thường gặp](#13-sự-cố-thường-gặp)
14. [Đã thử gì, chưa thử gì](#14-đã-thử-gì-chưa-thử-gì)

## 1. Chuẩn bị

Cần hai thứ:

- **Git**: để tải mã về.
- **Node.js bản 20 trở lên** (nên dùng bản 22 LTS): để chạy máy chủ và công cụ build.
  Node đã kèm `npm`.

Không cần cài cơ sở dữ liệu.
Dự án dùng SQLite, dữ liệu nằm trong một tệp `server/prisma/dev.db` tự được tạo.

Dùng cửa sổ dòng lệnh nào cũng được: PowerShell, Git Bash hay cmd trên Windows, Terminal trên macOS và Linux.
Sau khi cài xong Git hoặc Node, **đóng cửa sổ dòng lệnh đang mở và mở lại**, nếu không máy chưa nhận lệnh mới.

### Windows

Cài bằng trình cài đặt trên trang chính thức, hoặc bằng `winget` có sẵn trong Windows 11:

```powershell
winget install Git.Git
winget install OpenJS.NodeJS.LTS
```

Trang tải: <https://git-scm.com/download/win> và <https://nodejs.org> (chọn bản LTS).

### macOS

Nếu đã có Homebrew:

```bash
brew install git node
```

Không có Homebrew thì tải trình cài đặt Node LTS ở <https://nodejs.org>.
Gõ `git --version` lần đầu, macOS có thể đề nghị cài "Command Line Tools": bấm Install.

### Linux (Ubuntu, Debian)

```bash
sudo apt update
sudo apt install git openssl
```

Bản Node trong kho `apt` của nhiều bản Linux **cũ hơn 20**, nên cài Node bằng `nvm`.
Lệnh cài `nvm` mới nhất ghi ở <https://github.com/nvm-sh/nvm>.
Cài xong, mở lại Terminal rồi:

```bash
nvm install 22
```

### Kiểm tra phiên bản

```bash
node -v
npm -v
git --version
```

Thấy gì là đúng: `node -v` in ra `v20.` hoặc lớn hơn, ví dụ `v22.23.1`.
`npm -v` in một số phiên bản, ví dụ `10.9.8`.
`git --version` in ví dụ `git version 2.52.0.windows.1`.
`node -v` in `v18` hay nhỏ hơn thì phải cài lại Node, vì `npm run setup` sẽ từ chối chạy.

Nếu PowerShell báo `npm.ps1 cannot be loaded because running scripts is disabled`, xem mục [Sự cố thường gặp](#13-sự-cố-thường-gặp).

## 2. Tải mã và cài đặt

Chọn một thư mục để chứa dự án (ví dụ `Documents`), mở dòng lệnh ở đó rồi:

```bash
git clone https://github.com/3T216/House-renting-management.git
cd House-renting-management
```

Thấy gì là đúng: dòng đầu là `Cloning into 'House-renting-management'...`, sau vài giây về lại dấu nhắc lệnh, không có chữ `fatal`.
Gõ `ls` (PowerShell và Git Bash) hoặc `dir` (cmd) thấy các mục `client`, `server`, `docs`, `scripts`, `package.json`, `README.md`.

Kho đang để chế độ công khai (kiểm ngày 19/12/2026) nên clone không cần đăng nhập.
Nếu sau này kho chuyển sang riêng tư và Git hỏi tài khoản GitHub, đăng nhập bằng tài khoản đã được mời vào kho.

Bây giờ chạy một lệnh duy nhất:

```bash
npm run setup
```

Lệnh này làm năm việc, in ra từng bước `=== 1/5` đến `=== 5/5`:

| Bước | Việc | Thấy gì là đúng |
|---|---|---|
| 1/5 | Cài thư viện ở thư mục gốc, `server`, `client` (`npm install` ba lần) | Mỗi lần có dòng `added ... packages`. Lần đầu mất 1 đến 2 phút |
| 2/5 | Tạo `server/.env` với khóa đăng nhập ngẫu nhiên | `Đã tạo server/.env với khóa JWT ngẫu nhiên.` |
| 3/5 | Sinh Prisma Client (thư viện để máy chủ nói chuyện với SQLite) | `✔ Generated Prisma Client` |
| 4/5 | Tạo bảng trong cơ sở dữ liệu từ thư mục `migrations` | `All migrations have been successfully applied.` |
| 5/5 | Nạp dữ liệu mẫu | `Nạp dữ liệu mẫu thành công.` |

Đoạn cuối khi thành công (số kỳ tính theo ngày bạn chạy):

```text
=== 5/5 Nạp dữ liệu mẫu (chỉ khi cơ sở dữ liệu trống)
> node prisma/seed.js   (trong server)
--- Đang xóa dữ liệu cũ (nếu có)... ---
--- Đang tạo cài đặt chung... ---
--- Đang tạo tài khoản người dùng... ---
--- Đang tạo danh mục phòng trọ... ---
--- Đang tạo hợp đồng thuê phòng... ---
--- Đang tạo chỉ số điện nước và hóa đơn 6 tháng gần nhất... ---
--- Đang tạo chi phí vận hành... ---
--- Đang tạo các phản ánh / khiếu nại... ---
--- Đang tạo thông báo... ---
Nạp dữ liệu mẫu thành công.
  Kỳ có số liệu: 7/2026 đến 12/2026 (hôm nay 19/12/2026).

Xong. Chạy: npm run dev  (giao diện http://localhost:5173, máy chủ http://localhost:5000)
Đăng nhập thử: admin@gmail.com / admin123
```

Vài điều cần biết:

- Ở bước 1, thư viện của `client` có thể in `2 vulnerabilities (1 moderate, 1 high)`.
  Đây là **cảnh báo**, không phải lỗi, lệnh vẫn chạy tiếp.
  Đừng chạy `npm audit fix --force`: nó nâng `react-router-dom` lên bản 7 (thay đổi lớn, chưa thử với dự án này).
- Chạy `npm run setup` lần hai vẫn an toàn: `.env` giữ nguyên, dữ liệu đã có giữ nguyên, dữ liệu mẫu chỉ nạp khi cơ sở dữ liệu còn trống.
- Dòng `Cơ sở dữ liệu đã có dữ liệu, bỏ qua bước nạp mẫu` ở bước 5 là bình thường, không phải lỗi.
- Tệp `server/.env` chứa khóa bí mật của riêng máy bạn.
  Nó nằm trong `.gitignore` nên Git không đưa lên mạng.
  Đừng gửi nó cho ai.

## 3. Chạy và đăng nhập

```bash
npm run dev
```

Lệnh này bật cùng lúc hai tiến trình trong một cửa sổ: dòng bắt đầu bằng `[0]` là máy chủ, `[1]` là giao diện.
Thấy gì là đúng, sau vài giây:

```text
[1]   VITE v6.4.6  ready in 1080 ms
[1]
[1]   ➜  Local:   http://localhost:5173/
[1]   ➜  Network: use --host to expose
[0] Máy chủ đang chạy tại http://localhost:5000 (development)
```

Đừng đóng cửa sổ này: đóng là dừng cả hai.

Mở trình duyệt vào <http://localhost:5173>.
Thấy gì là đúng: trang **NhaTro Manager** với hai nút "Đăng nhập nhanh tài khoản mẫu" (Chủ Trọ Quản Lý và Người Thuê phòng P101) và ô email, mật khẩu bên dưới.

Muốn chắc máy chủ cũng sống, mở <http://localhost:5000/api/health>.
Thấy gì là đúng: `{"status":"OK","message":"House Renting Management API is running smoothly!", ...}`.

Đăng nhập bằng nút nhanh, hoặc gõ tay một trong các tài khoản mẫu:

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Chủ trọ | `admin@gmail.com` | `admin123` |
| Khách thuê phòng P101 | `hoang.nam@gmail.com` | `123456` |
| Khách thuê phòng P201 | `minh.anh@gmail.com` | `123456` |
| Khách thuê phòng P301 | `tuan.kiet@gmail.com` | `123456` |
| Khách chưa có phòng | `thu.ha@gmail.com` | `123456` |

Thấy gì là đúng: vào chủ trọ thì thanh bên trái có các mục **Tổng quan Dashboard**, **Sơ đồ phòng**, **Khách thuê**, **Hợp đồng thuê**, **Ghi số điện nước**, **Hóa đơn tiền phòng**, **Chi phí vận hành**, **Xử lý phản ánh**, **Thông báo khu trọ**, **Cài đặt**.
Vào khách thuê thì chỉ có **Thông tin phòng tôi**, **Hóa đơn & Nộp tiền**, **Gửi phản ánh sự cố**.
Nút nhanh chỉ hiện khi `DEMO_MODE=true` trong `server/.env` (mặc định đã bật).

Muốn dừng: bấm `Ctrl+C` trong cửa sổ đang chạy `npm run dev`.
Sau đó mở lại <http://localhost:5173> phải báo không kết nối được, chứng tỏ đã tắt hẳn.

Kịch bản thao tác cả một vòng (khách vào, thu tiền, trả phòng) ở [`kich-ban-demo.md`](kich-ban-demo.md).

## 4. Mã nguồn nằm ở đâu, một yêu cầu đi qua những đâu

```text
House-renting-management/
├─ package.json          các lệnh chạy chung: setup, dev, test, ...
├─ scripts/              setup.js, start.js, db-reset.js (chạy được trên cả ba hệ điều hành)
├─ client/               giao diện React + Vite
│  └─ src/
│     ├─ pages/          mỗi trang một tệp (landlord/, tenant/, auth/)
│     ├─ components/     khối giao diện dùng chung (Modal, Sidebar, VietQrModal, ...)
│     ├─ services/api.js axios dùng chung, tự gắn token đăng nhập
│     └─ context/        AuthContext: ai đang đăng nhập
├─ server/               máy chủ Express + Prisma
│  ├─ src/
│  │  ├─ server.js       điểm vào: áp migration nếu bật, mở cổng
│  │  ├─ app.js          dựng Express, gắn các nhóm đường dẫn /api/...
│  │  ├─ routes/         đường dẫn nào, ai được gọi, kiểm dữ liệu gì
│  │  ├─ controllers/    xử lý một yêu cầu cụ thể
│  │  ├─ services/       tính tiền, quyết toán, thống kê, PDF, Excel
│  │  ├─ validation/     luật kiểm dữ liệu gửi lên (zod)
│  │  └─ middlewares/    đăng nhập, phân quyền, nhận ảnh biên lai
│  ├─ prisma/            schema.prisma, migrations/, seed.js, dev.db (sau khi setup)
│  ├─ test/              23 tệp test
│  ├─ tools/             create-landlord.js, run-tests.js
│  └─ uploads/proofs/    ảnh biên lai khách nộp (tạo khi có người nộp)
├─ docs/                 tài liệu
├─ Dockerfile, render.yaml, .github/workflows/ci.yml
```

Một yêu cầu đi như sau, lấy ví dụ chủ trọ mở trang **Hóa đơn tiền phòng** (`client/src/pages/landlord/Invoices.jsx` gọi `api.get('/invoices')`):

```mermaid
sequenceDiagram
    autonumber
    participant B as Trình duyệt (React)
    participant V as Vite cổng 5173 (chỉ khi dev)
    participant E as Express cổng 5000
    participant P as Prisma Client
    participant D as SQLite dev.db

    B->>B: Invoices.jsx gọi api.get('/invoices')
    Note over B: axios thêm tiền tố /api và header Authorization Bearer token
    B->>V: GET /api/invoices
    V->>E: chuyển tiếp (proxy) sang cổng 5000
    E->>E: app.js chọn invoice.routes.js, authenticateToken kiểm token, validate kiểm tham số
    E->>P: controller getInvoices gọi prisma.invoice.findMany
    P->>D: câu lệnh SELECT
    D-->>P: các dòng hóa đơn
    P-->>E: đối tượng JavaScript
    E-->>V: JSON
    V-->>B: JSON
    B->>B: useLoad lưu vào state, trang vẽ bảng
```

Điểm cần nhớ:

- Giao diện **không bao giờ** gọi thẳng cổng 5000.
  Nó chỉ gọi đường dẫn tương đối `/api/...` trên chính địa chỉ đang mở.
  Khi dev, Vite chuyển tiếp sang cổng 5000 (khai ở `client/vite.config.js`).
  Khi chạy production, Express phục vụ luôn cả giao diện lẫn `/api`, nên chỉ có một cổng.
- Quyền được kiểm ở **máy chủ**, không chỉ ẩn nút trên giao diện.
  Khách thuê gọi API của chủ trọ sẽ nhận lỗi 403.
- Mọi thay đổi cấu trúc bảng đi qua `server/prisma/schema.prisma` và một thư mục trong `server/prisma/migrations/`.
- Muốn đọc thêm: [`api.md`](api.md) (từng API), [`co-so-du-lieu.md`](co-so-du-lieu.md) (các bảng), [`nghiep-vu.md`](nghiep-vu.md) (quy tắc nghiệp vụ).

## 5. Các lệnh npm

Chạy ở **thư mục gốc** của dự án (nơi có `package.json` ngoài cùng).

| Lệnh | Việc | Ghi chú |
|---|---|---|
| `npm run setup` | Cài thư viện, tạo `server/.env`, tạo cơ sở dữ liệu, nạp dữ liệu mẫu | Chạy lại nhiều lần vẫn an toàn. Dừng máy chủ trước (xem mục 13) |
| `npm run dev` | Bật máy chủ (cổng 5000) và giao diện (cổng 5173) | Máy chủ tự khởi động lại khi sửa mã trong `server/src` |
| `npm run server` | Chỉ bật máy chủ | Dùng khi muốn chạy giao diện ở cửa sổ khác |
| `npm run client` | Chỉ bật giao diện (Vite) | |
| `npm run build` | Build giao diện vào `client/dist` | Cần trước `npm start` |
| `npm start` | Chạy bản production: một tiến trình, một cổng (mặc định 5000) | Cần có `server/.env`. Xem mục 11 |
| `npm test` | Chạy bộ test máy chủ | Xem mục 10 |
| `npm run install:all` | `npm install` ở ba thư mục | `setup` đã gồm việc này |
| `npm run create-landlord -- <tham số>` | Tạo tài khoản chủ trọ đầu tiên, hoặc đặt lại mật khẩu chủ trọ | Xem mục 13 và [`trien-khai.md`](trien-khai.md) |
| `npm run db:migrate` | Tạo **migration mới** sau khi bạn sửa `schema.prisma` (`prisma migrate dev`) | Dành cho người sửa cấu trúc bảng, không dùng để cập nhật |
| `npm run db:seed` | Nạp dữ liệu mẫu nếu cơ sở dữ liệu còn trống | Muốn ép nạp lại thì xem ghi chú dưới bảng |
| `npm run db:reset` | **XÓA hết dữ liệu**, tạo lại bảng, nạp dữ liệu mẫu | Xem mục 8 |
| `npm run db:studio` | Mở Prisma Studio để xem và sửa dữ liệu | Xem mục 9 |

Lệnh chỉ có trong thư mục `server`, gọi từ gốc bằng `npm --prefix server run <tên>`:

| Lệnh | Việc |
|---|---|
| `npm --prefix server run db:deploy` | Chỉ áp các migration chưa áp (`prisma migrate deploy`), không hỏi gì, không xóa gì |
| `npm --prefix server run db:generate` | Sinh lại Prisma Client |

Ghi chú về tham số: ở thư mục gốc, `npm run db:seed -- --force`, `npm run db:migrate -- --name ten` và `npm run db:studio -- --port 5455` **không chuyển được tham số** xuống lệnh bên dưới, vì lệnh ngoài gọi `npm --prefix server run ...` mà không có dấu `--` ở cuối.
Npm nuốt tham số: `--force` in `npm warn using --force Recommended protections disabled.` và việc nạp mẫu bị bỏ qua, còn `--help` hiện trợ giúp của npm thay vì của Prisma.
Cách đúng là đi thẳng vào `server`:

```bash
npm --prefix server run db:seed -- --force
npm --prefix server run db:migrate -- --name ten-migration
```

`db:seed -- --force` xóa **toàn bộ** dữ liệu rồi nạp lại mẫu, cùng hậu quả với `db:reset`.
Riêng `create-landlord` thì dùng được ngay từ gốc vì tệp `package.json` đã xử lý.

## 6. Tệp `server/.env`

`npm run setup` tạo tệp này từ mẫu `server/.env.example`.
Mỗi dòng dạng `TÊN=giá trị`.
Dòng bắt đầu bằng `#` là chú thích.
**Sửa xong phải tắt và bật lại máy chủ** (`Ctrl+C`, `npm run dev`), vì tệp chỉ được đọc lúc khởi động.

| Biến | Giá trị trong `.env.example` | Ý nghĩa |
|---|---|---|
| `PORT` | `5000` | Cổng máy chủ. Đổi thì phải báo cho Vite, xem mục 13 |
| `NODE_ENV` | `development` | `npm start` tự đặt thành `production`, không cần sửa tay |
| `DATABASE_URL` | `"file:./dev.db"` | Tệp SQLite. Đường dẫn tính từ thư mục `server/prisma`, nên tệp nằm ở `server/prisma/dev.db` |
| `JWT_SECRET` | trống, `setup` điền chuỗi ngẫu nhiên | Khóa ký phiên đăng nhập. **Bắt buộc**. Trống hoặc là `changeme` thì máy chủ từ chối chạy. Đổi khóa là mọi người bị đăng xuất |
| `AUTO_MIGRATE` | trống | Tự áp migration lúc khởi động. Trống nghĩa là tắt ở dev, bật ở production |
| `AUTO_SEED` | trống | `true` thì lúc khởi động tự nạp dữ liệu mẫu nếu cơ sở dữ liệu trống. Chỉ cần cho bản demo trên mạng |
| `DEMO_MODE` | `true` | `true` thì trang đăng nhập hiện nút đăng nhập nhanh và thanh chuyển vai trò chủ trọ, khách |
| `CORS_ORIGIN` | trống | Danh sách địa chỉ được gọi API từ trình duyệt, cách nhau bằng dấu phẩy, hoặc `*`. Chạy trên máy này thì để trống |
| `ELECTRICITY_RATE` | `3500` | Giá điện, đồng mỗi kWh |
| `WATER_RATE` | `25000` | Giá nước, đồng mỗi m³ |
| `INTERNET_RATE` | `100000` | Tiền internet, đồng mỗi tháng |
| `TRASH_RATE` | `30000` | Tiền rác, đồng mỗi tháng |
| `BANK_ID`, `BANK_NAME` | `"MB"`, `"MB Bank"` | Ngân hàng nhận tiền, dùng để sinh mã QR |
| `BANK_ACCOUNT_NO`, `BANK_ACCOUNT_NAME` | số tài khoản mẫu | Tài khoản nhận tiền, nhớ đổi thành của bạn |

Các dòng giá và ngân hàng ở cuối bảng (từ `ELECTRICITY_RATE` đến `BANK_ACCOUNT_NAME`) **chỉ có tác dụng đúng một lần**: lúc bảng Cài đặt còn trống (khi nạp dữ liệu mẫu hoặc khi dùng lần đầu).
Sau đó muốn đổi thì vào trang **Cài đặt** trong ứng dụng, sửa trong `.env` không còn ảnh hưởng.

Còn ba biến không có trong `.env.example`, ít khi cần:

| Biến | Ý nghĩa |
|---|---|
| `UPLOADS_DIR` | Thư mục lưu ảnh biên lai. Mặc định `server/uploads` |
| `CLIENT_DIST_DIR` | Nơi Express tìm giao diện đã build. Mặc định `client/dist` |
| `LANDLORD_PASSWORD` | Chỉ dùng cho lệnh `create-landlord`, đặt ngay trên dòng lệnh, không ghi vào `.env` |

Biến `API_TARGET` thì dành cho Vite chứ không phải máy chủ: nó cho Vite biết máy chủ đang ở đâu (mặc định `http://localhost:5000`).
Nó đặt ở dòng lệnh, không đặt trong `server/.env`.

## 7. Xem trên điện thoại cùng Wi-Fi

Điện thoại và máy tính phải **cùng một mạng Wi-Fi**.
Chỉ làm ở mạng nhà tin cậy: dữ liệu mẫu có mật khẩu công khai, không nên mở ra quán cà phê hay Wi-Fi trường.

### Bước 1: biết địa chỉ IP của máy tính

| Hệ điều hành | Lệnh | Tìm dòng |
|---|---|---|
| Windows | `ipconfig` | `IPv4 Address` ở mục **Wireless LAN adapter Wi-Fi**, dạng `192.168.x.x` |
| macOS | `ipconfig getifaddr en0` | in thẳng địa chỉ (Wi-Fi thường là `en0`) |
| Linux | `hostname -I` | số đầu tiên |

Máy có cài VMware, WSL hay Docker thì `ipconfig` hiện thêm nhiều mục khác: chọn đúng mục Wi-Fi.

### Bước 2: chạy giao diện ở chế độ mở ra mạng

Vite mặc định **chỉ nghe trên `localhost`**, điện thoại không vào được.
Dòng `Network: use --host to expose` ở mục 3 chính là lời nhắc đó.
`npm run dev -- --host` vẫn chạy, nhưng cờ bị công cụ chạy song song nuốt mất và không tới Vite (dòng `Network` vẫn báo `use --host to expose`).
Nên tách làm **hai cửa sổ dòng lệnh**:

```bash
# cửa sổ 1: máy chủ
npm run server

# cửa sổ 2: giao diện, thêm --host
npm --prefix client run dev -- --host
```

Thấy gì là đúng ở cửa sổ 2: ngoài dòng `Local`, có các dòng `Network: http://192.168.x.x:5173/`, mỗi card mạng của máy một dòng.

### Bước 3: mở trên điện thoại

Trên điện thoại, mở trình duyệt và gõ `http://<địa chỉ IP ở bước 1>:5173`, ví dụ `http://192.168.1.178:5173`.
Dùng địa chỉ IP, đừng dùng tên máy: Vite chặn các tên máy lạ.

Thấy gì là đúng: trang đăng nhập hiện ra, đăng nhập được như trên máy tính.

**Có bị CORS chặn không?** Không.
Trang ở `http://192.168.x.x:5173` gọi `/api/...` trên **chính địa chỉ đó**, Vite chuyển tiếp sang máy chủ ở bên trong máy tính, nên trình duyệt thấy cùng một nguồn.
Không cần đặt `CORS_ORIGIN`.

**Cách thứ hai, gọn hơn: chạy bản production** (mục 11) rồi mở `http://<địa chỉ IP>:5000` trên điện thoại.
Chỉ có một cổng, không cần `--host`, vì Express nghe trên mọi card mạng.

Nếu điện thoại không vào được:

- Windows hiện hộp hỏi cho phép **Node.js** truy cập mạng lần đầu: chọn cả mạng riêng tư `[chưa gặp trên máy kiểm]`.
  Lỡ bấm hủy thì vào Windows Security, Firewall & network protection, Allow an app through firewall, bật Node.js.
- Wi-Fi đang đặt là mạng **Public** thì Windows chặn kết nối vào `[chưa gặp trên máy kiểm]`.
  Đổi sang mạng Private trong Settings, Network & internet, Wi-Fi.
- Một số router, Wi-Fi công cộng bật "cách ly thiết bị" (AP isolation) nên điện thoại không thấy máy tính `[chưa gặp trên máy kiểm]`.
  Thử bằng Wi-Fi nhà bạn hoặc điểm phát Wi-Fi từ chính điện thoại.
- Mã QR thanh toán được tải từ Internet (`img.vietqr.io`), nên điện thoại cần có mạng ngoài mới thấy mã.

## 8. Cập nhật khi có mã mới

Khi bạn bè đẩy mã mới lên GitHub, làm đúng thứ tự sau.
**Dữ liệu của bạn không mất**, vì cơ sở dữ liệu là tệp `dev.db` và Git không đụng tới nó.

```bash
# 1. Tắt máy chủ đang chạy (Ctrl+C). Trên Windows bắt buộc, xem mục 13.

# 2. Xem mình có sửa gì chưa lưu không
git status

# 3. Kéo mã mới
git pull

# 4. Cài lại thư viện, sinh lại Prisma Client, áp migration mới, giữ nguyên dữ liệu
npm run setup

# 5. Chạy lại
npm run dev
```

Giải thích:

- `npm run setup` ở bước 4 làm đủ ba việc cần: cài thư viện mới (nếu `package.json` đổi), áp **chỉ những migration chưa áp**, và **bỏ qua** việc nạp mẫu vì cơ sở dữ liệu đã có dữ liệu.
  Muốn chỉ áp migration thì `npm --prefix server run db:deploy`.
- Thấy gì là đúng ở bước 4: phần `4/5` liệt kê đúng những migration mới, ví dụ `Applying migration 20261219140000_invoice_stayed_days`.
  Không có migration mới thì in `No pending migrations to apply.`
- **Đừng dùng `npm run db:migrate` để cập nhật.** Lệnh đó dành cho người tạo migration mới và có thể hỏi xóa cả cơ sở dữ liệu `[chưa thử]`.

Nếu `git pull` báo:

```text
error: Your local changes to the following files would be overwritten by merge:
	client/package-lock.json
```

thì đó là do `npm install` tự ghi lại các tệp `package-lock.json` (không phải bạn sửa).
Nếu `git status` chỉ liệt kê các tệp `package-lock.json` và bạn chắc mình không sửa gì khác, bỏ thay đổi đó rồi kéo lại:

```bash
git restore package-lock.json client/package-lock.json server/package-lock.json
git pull
```

### Khi nào mới cần `db:reset`

`npm run db:reset` chỉ dùng trong hai trường hợp:

1. `npm run setup` dừng với thông báo `Cơ sở dữ liệu cũ được tạo bằng "db push" nên chưa có lịch sử migration`.
   Đây là cơ sở dữ liệu tạo từ bản rất cũ.
2. Bạn muốn **làm lại từ đầu**, hoặc dữ liệu mẫu bị bạn nghịch hỏng.
   Ngày tháng của dữ liệu mẫu tính theo ngày chạy, nên trước buổi demo cũng chạy lại cho hóa đơn "mới".

Nó **xóa**:

- tệp cơ sở dữ liệu (`server/prisma/dev.db` và các tệp phụ `-journal`, `-wal`, `-shm`): toàn bộ phòng, khách, hợp đồng, hóa đơn, điện nước, chi phí, phản ánh, thông báo, tài khoản (cả tài khoản bạn tự tạo), và Cài đặt;
- rồi tạo lại bảng và nạp lại dữ liệu mẫu, tài khoản mẫu quay về mật khẩu ban đầu.

Nó **không xóa**:

- `server/.env` (khóa đăng nhập giữ nguyên);
- ảnh biên lai trong `server/uploads/proofs/`: ảnh cũ vẫn nằm đó nhưng không còn hóa đơn nào trỏ tới.
  Muốn sạch thì tự xóa các tệp trong thư mục này.

Phải tắt máy chủ và Prisma Studio trước.
Trên Windows, nếu quên, lệnh dừng ở bước đầu với lỗi `EBUSY: resource busy or locked` và **không xóa gì**: tắt máy chủ rồi chạy lại.
Trên macOS và Linux, lệnh có thể xóa được tệp đang mở, nên cũng cần tắt trước để khỏi hỏng giữa chừng `[chưa thử trên máy này]`.

Cách làm lại dữ liệu mà không cần cài lại thư viện:

```bash
npm run db:reset
```

Thấy gì là đúng: các dòng `=== Xóa cơ sở dữ liệu prisma\dev.db`, rồi `Applying migration ...`, rồi `Nạp dữ liệu mẫu thành công.`

## 9. Xem dữ liệu bằng Prisma Studio

```bash
npm run db:studio
```

Thấy gì là đúng: dòng `Prisma Studio is up on http://localhost:5555`.
Mở địa chỉ đó: bên trái là danh sách bảng (`User`, `Room`, `Contract`, `Invoice`, ...), bấm vào một bảng để xem từng dòng, có thể sửa trực tiếp.
Cổng mặc định 5555 `[chưa thử đúng cổng này trên máy kiểm]`; đã thử với cổng khác.

Muốn đổi cổng hoặc không tự mở trình duyệt:

```bash
npm --prefix server run db:studio -- --port 5455 --browser none
```

Cẩn thận: sửa trong Studio là ghi thẳng vào dữ liệu, không có nút hoàn tác.
Tắt bằng `Ctrl+C`.
Tắt trước khi chạy `db:reset` hoặc `setup` trên Windows.

## 10. Chạy kiểm thử

```bash
npm test
```

Thấy gì là đúng: chạy khoảng 1 phút, mỗi dòng `✔` là một test đạt, cuối cùng:

```text
ℹ tests 205
ℹ pass 205
ℹ fail 0
```

Bộ test dùng cơ sở dữ liệu SQLite tạm riêng (thư mục `server/.test-tmp`), **không đụng** tới `dev.db`, và không cần `.env`.
Test có bật vài máy chủ thử ở cổng ngẫu nhiên trong dải 5100 đến 5199, nên máy đang dùng các cổng đó thì test tự chọn cổng khác.

Chạy riêng một tệp:

```bash
npm test -- test/billing.test.js
```

Giao diện chưa có test tự động.
Kiểm giao diện bằng cách `npm run build` (phải build được, không có lỗi) và bấm thử.

## 11. Chạy thử bản production trên máy

Đây là cách chạy giống như khi đưa lên mạng: một tiến trình, một cổng, giao diện đã build sẵn.

```bash
npm run build
npm start
```

Thấy gì là đúng ở `npm run build`: nhiều dòng `dist/assets/...`, cuối cùng `✓ built in ...s`.
Thấy gì là đúng ở `npm start`:

```text
> node scripts/start.js

Cơ sở dữ liệu đã khớp với migration, không có gì để áp.
Máy chủ đang chạy tại http://localhost:5000 (production)
```

Mở <http://localhost:5000> (cổng 5000, **không phải** 5173): thấy trang đăng nhập.
Khác với dev: không cần Vite, tải lại một trang như `/landlord/rooms` vẫn vào được, và CORS đóng với mọi nguồn khác.

Muốn dùng cổng khác, đặt `PORT` ngay trên dòng lệnh:

```bash
# bash, Git Bash, macOS, Linux
PORT=5100 npm start

# PowerShell
$env:PORT = '5100'; npm start

# cmd
set PORT=5100
npm start
```

Sửa giao diện xong phải `npm run build` lại thì bản production mới thấy thay đổi.
`npm start` đòi có `server/.env`: chưa có thì báo `Chưa có server/.env.
Chạy "npm run setup" trước.`
Tắt bằng `Ctrl+C`.

## 12. Chạy bằng Docker

Cách này **không cần cài Node**, chỉ cần Docker (Docker Desktop trên Windows và macOS, Docker Engine trên Linux).
Docker nặng hơn nhiều so với `npm run dev` và không dùng để lập trình hằng ngày.
Dùng khi muốn thử đúng cái ảnh sẽ chạy trên Render.

Tạo một khóa ngẫu nhiên (cần Node, hoặc tự gõ một chuỗi dài bất kỳ):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Dựng ảnh và chạy (thay `<khoa>` bằng chuỗi vừa tạo), **viết trên một dòng** để chạy được cả trong PowerShell:

```bash
docker build -t nha-tro .
docker run -d --name nha-tro -p 5000:5000 -v nha-tro-data:/var/data -e JWT_SECRET=<khoa> -e AUTO_SEED=true -e DEMO_MODE=true nha-tro
```

Mở <http://localhost:5000>, đăng nhập bằng tài khoản mẫu như mục 3.

Giải thích các cờ:

- `-p 5000:5000`: cổng 5000 của máy nối vào cổng 5000 trong container.
  Cổng 5000 của máy bận thì đổi số bên trái, ví dụ `-p 5050:5000`, rồi mở `http://localhost:5050`.
- `-v nha-tro-data:/var/data`: **giữ dữ liệu**.
  Cơ sở dữ liệu và ảnh biên lai nằm trong `/var/data` của container.
  Không có cờ này thì xóa container là mất hết.
- `AUTO_SEED=true`: nạp dữ liệu mẫu khi cơ sở dữ liệu trống.
  `DEMO_MODE=true`: hiện nút đăng nhập nhanh.

Các lệnh thường dùng:

| Lệnh | Việc |
|---|---|
| `docker logs nha-tro` | Xem log máy chủ |
| `docker stop nha-tro` | Dừng. Dữ liệu vẫn còn trong volume |
| `docker start nha-tro` | Bật lại |
| `docker rm nha-tro` | Xóa container (dữ liệu trong volume vẫn còn) |
| `docker volume rm nha-tro-data` | **Xóa dữ liệu**. Phải `docker rm` container trước |
| `docker exec nha-tro node tools/create-landlord.js --reset-password` | Đặt lại mật khẩu chủ trọ trong container |

Dùng thật thì bỏ `AUTO_SEED` và `DEMO_MODE`, rồi tạo chủ trọ bằng `create-landlord`: xem [`trien-khai.md`](trien-khai.md).

Docker đã được dựng và chạy thử tự động trên GitHub Actions (job "Ảnh Docker, dựng và chạy thử"), nhưng **chưa chạy trên máy Windows của người viết tài liệu** `[CHƯA THỬ trên máy này]`.

## 13. Sự cố thường gặp

Thông báo của máy chủ, Prisma, Vite, npm, PowerShell trong cột trái là **kết quả thật** lấy được khi cố tình gây lỗi trên máy kiểm.
Dòng có ghi `[chưa tái hiện]` thì lấy từ mã nguồn hoặc suy luận, chưa gặp trên máy kiểm.

| Thấy gì | Nguyên nhân | Cách xử lý |
|---|---|---|
| `Cần Node.js 20 trở lên (đang dùng ...)` | Node cũ | Cài Node 22 LTS (mục 1), mở lại dòng lệnh, `node -v` kiểm lại |
| PowerShell: `npm : File C:\...\npm.ps1 cannot be loaded because running scripts is disabled on this system` | Windows chặn chạy tệp `.ps1` | Chạy một lần `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` rồi gõ `Y` (không cần quyền quản trị) `[chưa chạy lệnh này trên máy kiểm]`. Hoặc dùng `npm.cmd` thay `npm`, hoặc dùng cmd hay Git Bash. Đã tái hiện lỗi và xác nhận `npm.cmd` chạy được |
| `Cổng 5000 đang được chương trình khác dùng. Đổi PORT trong server/.env hoặc tắt chương trình đó.` | Có chương trình khác (hay một lần `npm run dev` cũ quên tắt) giữ cổng 5000. **macOS** hay gặp: chức năng AirPlay Receiver dùng cổng 5000 `[chưa tái hiện, chưa thử trên macOS]` | Tìm chủ của cổng (bên dưới bảng). Hoặc đổi sang cổng khác theo hướng dẫn bên dưới bảng |
| Vite in `Port 5173 is in use, trying another one...` | Cổng 5173 bận | Không phải lỗi: Vite tự nhảy sang 5174 hoặc số kế tiếp. Mở đúng địa chỉ ở dòng `Local:` mới. Thường là do còn một cửa sổ `npm run dev` cũ, nên tắt nó đi |
| `Không khởi động được máy chủ: Thiếu JWT_SECRET trong server/.env (hoặc đang để giá trị mẫu).` | Chưa có `server/.env`, hoặc `JWT_SECRET` trống | Chạy `npm run setup` (tự điền khóa). Hoặc mở `server/.env`, điền `JWT_SECRET="` một chuỗi ngẫu nhiên dài `"` |
| `SyntaxError: Named export 'PrismaClient' not found. The requested module '@prisma/client' is a CommonJS module` | Prisma Client chưa được sinh (mới clone chưa chạy `setup`, hoặc xóa `node_modules`) | `npm --prefix server run db:generate`, hoặc `npm run setup` |
| Windows: `EPERM: operation not permitted, rename '...query_engine-windows.dll.node.tmp...'` khi chạy `setup` hay `db:generate` | Máy chủ đang chạy giữ tệp khóa, Windows không cho ghi đè | Dừng máy chủ (`Ctrl+C`, và Prisma Studio nếu đang mở), chạy lại lệnh. Hay gặp nhất khi quên tắt `npm run dev` rồi chạy `setup` sau `git pull` |
| Windows: `EBUSY: resource busy or locked, unlink '...dev.db'` khi `db:reset` | Máy chủ hoặc Prisma Studio đang mở tệp dữ liệu | Tắt chúng rồi chạy lại. Dữ liệu chưa bị xóa gì |
| `Cơ sở dữ liệu cũ được tạo bằng "db push" nên chưa có lịch sử migration` khi `setup` | Cơ sở dữ liệu tạo từ bản rất cũ | Không cần giữ dữ liệu cũ thì `npm run db:reset` |
| `git pull` báo `Your local changes to the following files would be overwritten by merge: ... package-lock.json` | `npm install` đã ghi lại tệp khóa | Mục 8: `git restore` ba tệp `package-lock.json` rồi `git pull` lại |
| Đăng nhập báo vượt số lần thử (mã 429) `[chưa tái hiện, có test tự động]` | Sai mật khẩu quá 10 lần trong 15 phút với cùng một email | Chờ 15 phút, hoặc tắt bật máy chủ (bộ đếm nằm trong bộ nhớ nên về 0) |
| Trang mở được nhưng mọi thứ báo lỗi, không đăng nhập được `[chưa tái hiện]` | Máy chủ chưa chạy hoặc đã chết | Nhìn cửa sổ `npm run dev` có dòng `[0] Máy chủ đang chạy tại ...` không. Mở <http://localhost:5000/api/health> thử |
| Mã QR không hiện, có dòng `Không tải được ảnh mã QR (có thể do mất mạng)` `[chưa tái hiện, đọc từ mã]` | Ảnh QR tải từ `img.vietqr.io`, cần Internet | Kiểm tra mạng. Hóa đơn vẫn có thông tin chuyển khoản bên cạnh để gõ tay |
| Mã QR không hiện, có dòng `Chủ trọ chưa cài tài khoản ngân hàng nhận tiền` `[chưa tái hiện, đọc từ mã]` | Trang **Cài đặt** chưa điền tài khoản ngân hàng | Vào **Cài đặt** bằng tài khoản chủ trọ, điền ngân hàng và số tài khoản |
| Quên mật khẩu **chủ trọ** | | `npm run create-landlord -- --reset-password`: in ra mật khẩu mới ngẫu nhiên, **chỉ hiện một lần** (bên dưới bảng) |
| Quên mật khẩu **khách thuê** | | Chủ trọ vào **Khách thuê**, bấm nút đặt lại mật khẩu ở dòng của khách |
| Muốn mọi thứ về như mới cài | | `npm run db:reset` (xóa hết dữ liệu, xem mục 8) |
| `npm install` hay `npm run setup` báo lỗi mạng (`ETIMEDOUT`, `ENOTFOUND`) `[chưa tái hiện]` | Mất mạng, hoặc mạng chặn `registry.npmjs.org` | Kiểm tra mạng rồi chạy lại. `setup` chạy lại an toàn |
| Linux: Prisma báo thiếu `libssl` hoặc `openssl` `[chưa tái hiện]` | Máy chưa có thư viện openssl | `sudo apt install openssl` |

### Tìm và tắt chương trình đang giữ một cổng

Thay `5000` bằng cổng đang bị báo.

Windows (PowerShell hoặc cmd):

```powershell
netstat -ano | findstr :5000
```

Cột cuối của dòng có chữ `LISTENING` là số PID.
Xem đó là chương trình nào, rồi tắt **chỉ khi chắc nó là của bạn**:

```powershell
tasklist /FI "PID eq 12345"
taskkill /PID 12345
```

Nếu `taskkill` báo `can only be terminated forcefully (with /F option)`, thêm `/F` sau khi đã chắc đó là tiến trình của bạn.

macOS và Linux:

```bash
lsof -i :5000
kill 12345
```

### Đổi cổng máy chủ

Ví dụ chuyển máy chủ sang cổng 5001.
Sửa `PORT=5001` trong `server/.env`, rồi báo cho Vite biết máy chủ ở đâu bằng `API_TARGET`:

```bash
# bash, Git Bash, macOS, Linux
API_TARGET=http://localhost:5001 npm run dev

# PowerShell
$env:API_TARGET = 'http://localhost:5001'; npm run dev

# cmd
set API_TARGET=http://localhost:5001
npm run dev
```

Thấy gì là đúng: dòng `[0] Máy chủ đang chạy tại http://localhost:5001 (development)`, trang vẫn mở ở <http://localhost:5173> và đăng nhập được.
Quên `API_TARGET` thì giao diện vẫn gọi cổng 5000 và mọi yêu cầu báo lỗi.

### Đặt lại mật khẩu chủ trọ

```bash
npm run create-landlord -- --reset-password
```

Thấy gì là đúng:

```text
Đã đặt lại mật khẩu cho admin@gmail.com.
Mật khẩu (chỉ hiện một lần): ufDBDVac1_1T62GH
```

Muốn tự chọn mật khẩu (tối thiểu 6 ký tự), đặt biến `LANDLORD_PASSWORD` ngay trước lệnh, tùy dòng lệnh bạn dùng:

```bash
# bash, Git Bash, macOS, Linux
LANDLORD_PASSWORD='mat-khau-cua-ban' npm run create-landlord -- --reset-password

# PowerShell
$env:LANDLORD_PASSWORD = 'mat-khau-cua-ban'; npm run create-landlord -- --reset-password

# cmd (hai dòng riêng, không nối bằng &&)
set LANDLORD_PASSWORD=mat-khau-cua-ban
npm run create-landlord -- --reset-password
```

Mật khẩu không nhận qua tham số dòng lệnh, vì tham số nằm lại trong lịch sử lệnh của máy.
Mật khẩu ngắn hơn 6 ký tự thì lệnh in `Mật khẩu tối thiểu 6 ký tự.` và không đổi gì.
Chỉ có **một** tài khoản chủ trọ: lệnh tạo mới (`--email`, `--name`) trên cơ sở dữ liệu đã có chủ trọ sẽ từ chối.

## 14. Đã thử gì, chưa thử gì

Mốc kiểm: 19/12/2026, máy Windows 11, Node 22.23.1, npm 10.9.8, Git 2.52.0, mã chạy ở commit `3c297fe` (các commit sau đó chỉ sửa tài liệu), trên một bản clone mới làm lại từ đầu sau khi tài liệu được commit.
Bản clone lấy từ cây làm việc cục bộ thay vì từ GitHub, nên lệnh `git clone` với địa chỉ GitHub trong mục 2 chưa chạy lại bằng đường mạng.

**Đã chạy thật trên máy đó và thấy đúng như tài liệu:**

- `npm run setup` trên bản clone mới (khoảng 2 phút, có bộ đệm npm); chạy lại lần hai khi máy chủ đang chạy để xem lỗi `EPERM`.
- `npm run dev` ở đúng cổng 5000 và 5173: trang đăng nhập hiện (chụp bằng trình duyệt không giao diện), `/api/health` trả OK, đăng nhập qua Vite được.
  Có hai bản dev chạy song song khi thử cổng bận.
- `npm test` (205 test đạt), chạy riêng một tệp test.
- `npm run build` rồi `npm start` ở cổng thử: `/`, đường dẫn của giao diện và `/api/health` trả 200, cả qua địa chỉ IP Wi-Fi của máy.
- `--host` của Vite: không có thì địa chỉ IP Wi-Fi không vào được cổng 5173, có thì vào được và đăng nhập qua địa chỉ đó thành công.
- Đổi cổng máy chủ bằng `PORT` kèm `API_TARGET`.
- Cập nhật mã: lùi bản clone về một commit cũ (3 migration), ghi dữ liệu riêng, `git pull`, `npm run setup`.
  Kết quả: migration mới được áp, dữ liệu riêng và 16 hóa đơn còn nguyên, mẫu không bị nạp lại.
  Gặp đúng lỗi `git pull` vì `package-lock.json`.
- `db:reset` (khi máy chủ đang chạy thì dừng ở `EBUSY`, cơ sở dữ liệu còn nguyên), `db:seed` với và không có `--force`.
- Prisma Studio (cổng thử 5455).
- `create-landlord` trên cơ sở dữ liệu trống: tạo, đặt lại mật khẩu, mật khẩu quá ngắn, chủ trọ đã tồn tại; từ bash, PowerShell, cmd; tên có dấu giữ nguyên.
- Các thông báo lỗi trong bảng sự cố không đánh dấu `[chưa tái hiện]`.

**Chưa thử trên máy đó:**

- Cài Git và Node bằng `winget`, Homebrew, `nvm` (chỉ kiểm lệnh xem phiên bản).
- Toàn bộ trên **macOS** và **Linux**: cổng 5000 bị AirPlay chiếm, `ipconfig getifaddr en0`, `hostname -I`, `lsof`, thiếu `libssl`.
- **Điện thoại thật** vào qua Wi-Fi.
  Đã thử bằng cách gọi từ chính máy tính qua địa chỉ IP Wi-Fi; hộp thoại tường lửa của Windows và chế độ cách ly thiết bị của router là suy luận, chưa gặp.
- Lệnh `Set-ExecutionPolicy` (chỉ tái hiện lỗi và cách `npm.cmd` đi vòng).
- **Docker**: không dùng Docker trên máy này.
  Các lệnh trong mục 12 lấy từ `README.md`, `Dockerfile` và job CI đã chạy thật trên GitHub Actions.
- Cổng 5555 mặc định của Prisma Studio.
- Mở trình duyệt thật và bấm qua từng trang sau khi đăng nhập (đã kiểm trang đăng nhập và API, chưa bấm từng nút).
