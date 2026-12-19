# Triển khai

Tài liệu này nói cách đưa hệ thống lên chạy thật: chạy trên máy, đóng gói bằng Docker, và đưa lên mạng bằng Render.
Phần Render viết thành từng bước cho **gói miễn phí**, dành cho người chưa từng deploy.
Cuối tài liệu có bảng ghi rõ **điều gì đã kiểm chứng, điều gì chưa**.

Chưa chạy được trên máy mình thì đọc [`chay-local.md`](chay-local.md) trước: đưa lên mạng chỉ là chạy lại cùng chương trình ở một máy khác.

Mục lục:

1. [Bức tranh chung](#1-bức-tranh-chung)
2. [Biến môi trường](#2-biến-môi-trường)
3. [Cách 1: tự chạy trên một máy](#3-cách-1-tự-chạy-trên-một-máy-không-docker)
4. [Cách 2: Docker](#4-cách-2-docker)
5. [Cách 3: đưa lên Render, gói miễn phí, từng bước](#5-cách-3-đưa-lên-render-gói-miễn-phí-từng-bước)
6. [Đổi sang gói trả phí để giữ dữ liệu](#6-đổi-sang-gói-trả-phí-để-giữ-dữ-liệu)
7. [Chạy thật, không dùng dữ liệu mẫu](#7-chạy-thật-không-dùng-dữ-liệu-mẫu)
8. [Sao lưu và phục hồi](#8-sao-lưu-và-phục-hồi)
9. [Kiểm tra tự động (CI)](#9-kiểm-tra-tự-động-ci)
10. [Vận hành](#10-vận-hành)
11. [Danh sách kiểm trước buổi bảo vệ](#11-danh-sách-kiểm-trước-buổi-bảo-vệ)
12. [Tài liệu Render đã tra](#12-tài-liệu-render-đã-tra)
13. [Đã kiểm chứng gì, chưa kiểm chứng gì](#13-đã-kiểm-chứng-gì-chưa-kiểm-chứng-gì)

## 1. Bức tranh chung

Khi chạy thật chỉ có **một tiến trình Node, một cổng**.
Express vừa trả API (`/api/...`) vừa phục vụ giao diện đã build (`client/dist`), nên không cần Nginx hay Vite.

```mermaid
flowchart LR
    TR["Trình duyệt"] -->|"HTTPS"| RD["Render<br/>(HTTPS, chuyển tiếp)"]
    RD -->|"HTTP, cổng PORT"| EX["Express (Node 22)<br/>API và giao diện"]
    EX --> DB[("SQLite<br/>/var/data/house.db")]
    EX --> UP[("Ảnh biên lai<br/>/var/data/uploads/proofs")]
    subgraph DISK["Thư mục /var/data<br/>(bền vững chỉ khi có gắn ổ đĩa)"]
        DB
        UP
    end
```

Hai thứ cần giữ lâu dài đều nằm trong thư mục `/var/data`: tệp cơ sở dữ liệu SQLite và ảnh biên lai.
Mất thư mục này là mất hết dữ liệu, nên phải gắn ổ đĩa hoặc volume vào đó.
**Gói miễn phí của Render không có ổ đĩa**, nên ở gói đó thư mục này mất mỗi lần dịch vụ ngủ, khởi động lại hoặc deploy lại (mục 5.9).

Lúc khởi động (`server/src/server.js`), máy chủ làm theo thứ tự:

1. Kiểm `JWT_SECRET`: thiếu hoặc còn giá trị mẫu thì báo lỗi và dừng.
2. Áp các migration chưa áp (`prisma migrate deploy`), nếu `AUTO_MIGRATE` bật.
   Mặc định bật khi `NODE_ENV=production`.
3. Nạp dữ liệu mẫu, nếu `AUTO_SEED=true` **và** cơ sở dữ liệu còn trống.
   Đã có dữ liệu thì bỏ qua.
4. Mở cổng `PORT`.

Bước 2 hoặc 3 lỗi thì máy chủ in `Không khởi động được máy chủ: ...` và thoát với mã 1, không mở cổng nửa vời.
Log khi chạy bình thường có các dòng:

```text
Đã áp dụng migration mới cho cơ sở dữ liệu.
Cơ sở dữ liệu còn trống: đã nạp dữ liệu mẫu.
Máy chủ đang chạy tại http://localhost:5000 (production)
```

Lần khởi động sau trên cùng cơ sở dữ liệu thì thay bằng `Cơ sở dữ liệu đã khớp với migration, không có gì để áp.` và `Cơ sở dữ liệu đã có dữ liệu, không nạp mẫu.`
Đây là các dòng thật trong nhật ký của job Docker ở GitHub Actions (mục 9).
Số cổng trong dòng cuối là cổng máy chủ đang dùng: trên Render là `10000` (cổng mặc định của Render, mục 5.4).

## 2. Biến môi trường

Máy chủ đọc biến môi trường (khi chạy trên máy thì đọc thêm từ `server/.env`).
Mẫu đầy đủ nằm ở `server/.env.example`, giải thích từng dòng ở [`chay-local.md`](chay-local.md#6-tệp-serverenv).

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `NODE_ENV` | `development` | `production` thì Express phục vụ giao diện, CORS chỉ cho cùng nguồn, tự áp migration |
| `PORT` | `5000` | Cổng lắng nghe. Render tự đặt biến này, không cần khai |
| `DATABASE_URL` | `file:./dev.db` (trong `.env.example`) | Đường dẫn tệp SQLite. Trong Docker: `file:/var/data/house.db` |
| `UPLOADS_DIR` | `server/uploads` | Thư mục lưu ảnh biên lai (nằm ngoài vùng phục vụ tĩnh, chỉ đọc qua API có kiểm quyền). Trong Docker: `/var/data/uploads` |
| `JWT_SECRET` | không có | Khóa ký phiên đăng nhập. **Bắt buộc**. Dùng chuỗi ngẫu nhiên dài. Đổi khóa là mọi người bị đăng xuất |
| `AUTO_MIGRATE` | bật ở production, tắt ở dev | Tự áp migration lúc khởi động |
| `AUTO_SEED` | tắt | Nạp dữ liệu mẫu khi cơ sở dữ liệu trống (cho bản demo) |
| `DEMO_MODE` | tắt | `true` thì giao diện hiện nút đăng nhập nhanh và chuyển vai trò mẫu |
| `CORS_ORIGIN` | trống | Các nguồn được gọi API từ trình duyệt, cách nhau bằng dấu phẩy, hoặc `*`. Trống: dev cho `localhost:5173`, production chỉ cùng nguồn |
| `CLIENT_DIST_DIR` | `client/dist` | Nơi Express tìm giao diện đã build |
| `LANDLORD_PASSWORD` | không có | Chỉ dùng cho lệnh `create-landlord`: mật khẩu muốn đặt. Không đặt thì lệnh tự sinh một mật khẩu |

Giá trị ban đầu của trang Cài đặt, **chỉ dùng lần đầu** (sau đó chủ trọ sửa ngay trong ứng dụng, đổi biến cũng không ảnh hưởng nữa):

| Biến | Mặc định |
|---|---|
| `ELECTRICITY_RATE` | 3500 (đồng/kWh) |
| `WATER_RATE` | 25000 (đồng/m³) |
| `INTERNET_RATE` | 100000 (đồng/tháng) |
| `TRASH_RATE` | 30000 (đồng/tháng) |
| `BANK_ID`, `BANK_NAME` | `MB`, `MB Bank` |
| `BANK_ACCOUNT_NO`, `BANK_ACCOUNT_NAME` | tài khoản mẫu, nhớ đổi sang tài khoản thật |

Tạo một `JWT_SECRET` ngẫu nhiên (cần Node):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Trên Render không cần tự tạo: `render.yaml` đã khai `generateValue: true`.

## 3. Cách 1: tự chạy trên một máy (không Docker)

```bash
npm run setup   # cài thư viện, tạo server/.env có JWT_SECRET ngẫu nhiên, tạo CSDL, nạp dữ liệu mẫu
npm run build   # build giao diện vào client/dist
npm start       # NODE_ENV=production, một cổng: http://localhost:5000
```

`npm start` (`scripts/start.js`) đòi có `server/.env`.
Chưa build giao diện thì cảnh báo và chỉ phục vụ API.
Hướng dẫn từng bước, kèm kết quả thật và bảng sự cố: [`chay-local.md`](chay-local.md#11-chạy-thử-bản-production-trên-máy).

## 4. Cách 2: Docker

`Dockerfile` ở gốc kho chia **ba tầng** để ảnh cuối nhỏ và sạch:

```mermaid
flowchart LR
    A["Tầng 1: client-build<br/>npm ci, npm run build<br/>(Vite, React nằm lại đây)"] -->|"chỉ chép client/dist"| C
    B["Tầng 2: server-deps<br/>npm ci --omit=dev<br/>npx prisma generate"] -->|"chỉ chép node_modules"| C
    C["Tầng 3: runtime<br/>node:22-bookworm-slim<br/>chạy node src/server.js"]
```

- **Tầng 1** dựng giao diện.
  Công cụ build không vào ảnh cuối.
- **Tầng 2** cài thư viện máy chủ **không gồm công cụ test** và sinh Prisma Client.
  Cần `openssl` vì bộ máy truy vấn của Prisma nạp nó trên Debian bản gọn.
- **Tầng 3** chỉ chép `server/{node_modules,package.json,prisma,src}`, `server/tools/create-landlord.js` và `client/dist`.
  Có `HEALTHCHECK` gọi `/api/health` mỗi 30 giây.

`prisma` (công cụ dòng lệnh) nằm trong `dependencies` chứ không phải `devDependencies`, vì máy chủ gọi nó lúc khởi động để áp migration.
Bỏ `--omit=dev` ở tầng 2 cũng được nhưng ảnh sẽ to hơn.

Dựng và chạy:

```bash
docker build -t nha-tro .
docker run -d --name nha-tro -p 5000:5000 -v nha-tro-data:/var/data -e JWT_SECRET=<chuoi-ngau-nhien-dai> -e AUTO_SEED=true -e DEMO_MODE=true nha-tro
```

Mở `http://localhost:5000`.
Cờ `-v nha-tro-data:/var/data` là bắt buộc nếu muốn giữ dữ liệu: không gắn volume thì container bị xóa là mất tất cả.
Các lệnh dừng, bật, xem log, xóa dữ liệu: [`chay-local.md`](chay-local.md#12-chạy-bằng-docker).

Bản dùng thật thì bỏ `AUTO_SEED` và `DEMO_MODE`, rồi tạo tài khoản chủ trọ đầu tiên bằng lệnh có sẵn (mục 7):

```bash
docker exec -it nha-tro node tools/create-landlord.js --email chu@vidu.vn --name "Nguyễn Văn A"
```

Container chạy bằng người dùng `root`.
Lý do: ổ đĩa bền vững của Render gắn vào với quyền của root, và một người dùng thường không ghi vào được `[CHƯA ĐO]`: đây là suy luận, chưa thử trên Render thật.
Nếu triển khai chỗ khác mà volume cho phép, nên thêm người dùng không đặc quyền.

Docker **đã được dựng và chạy thử trên GitHub Actions** (job "Ảnh Docker, dựng và chạy thử", mục 9): ảnh dựng được, khởi động với dữ liệu mẫu, đăng nhập, mở giao diện, tải PDF, đặt lại mật khẩu chủ trọ bằng `create-landlord`, khởi động lại container mà dữ liệu còn nguyên.
Trên máy Windows của người viết tài liệu thì **chưa chạy Docker** (mục 13).

## 5. Cách 3: đưa lên Render, gói miễn phí, từng bước

[Render](https://render.com) là dịch vụ chạy ứng dụng trên mạng.
`render.yaml` ở gốc kho là bản mô tả (Blueprint): Render đọc nó rồi dựng và chạy ứng dụng theo `Dockerfile`, bạn không phải tự cấu hình từng ô.
Thông tin về Render trong mục này lấy từ tài liệu chính thức, tra ngày 19/12/2026, danh sách trang ở mục 12.
Render hay đổi tên nút và giá: thấy khác thì tin giao diện đang hiện và tra lại tài liệu.

**Chưa ai làm các bước này trên Render thật.**
Mọi chỗ "thấy gì là đúng" ở mục này là suy từ tài liệu Render và từ log của job Docker ở GitHub Actions, không phải từ màn hình Render đã chụp.
Gặp chỗ khác thì tin màn hình đang hiện, và ghi lại để sửa tài liệu này.

Gói miễn phí hợp để **cho thầy cô xem thử**, không hợp để dùng thật: dữ liệu mất (mục 5.9).
Dùng thật thì làm tiếp mục 6 và 7.

Cả quy trình:

```mermaid
flowchart LR
    A["Đẩy mã lên nhánh main<br/>của GitHub"] --> B["Render nhận thay đổi<br/>(Auto Deploy)"]
    B --> C["Dựng ảnh từ Dockerfile"]
    C --> D["Khởi động container<br/>áp migration, nạp mẫu nếu bật"]
    D --> E{"GET /api/health<br/>trả 2xx hoặc 3xx<br/>trong 5 giây?"}
    E -- "Có" --> F["Chuyển lưu lượng sang bản mới<br/>trạng thái Live"]
    E -- "Không, sau 15 phút" --> G["Hủy deploy<br/>bản cũ (nếu có) vẫn chạy"]
```

### 5.1 Trước khi bắt đầu

Cần có:

- Một tài khoản GitHub, và mã dự án đã nằm trên GitHub.
  Mở trang kho trên GitHub, phải thấy `render.yaml` và `Dockerfile` ngay ở thư mục gốc.
- Mã mới nhất đã được đẩy lên nhánh `main`: chạy `git status` và `git log origin/main..HEAD`, không còn commit nào chưa đẩy.
- Đã chạy được dự án trên máy ([`chay-local.md`](chay-local.md)), để biết nếu lỗi thì lỗi nằm ở Render chứ không phải ở mã.
- Không cần thẻ ngân hàng cho gói miễn phí.
  Tài liệu Render nói hướng dẫn dùng tài nguyên miễn phí "No payment is required" ([Your first Render deploy](https://render.com/docs/your-first-deploy)).
  `render.yaml` của dự án có ghi rõ `plan: free`, điều này quan trọng: nếu bỏ trống `plan`, Render dùng gói trả phí nhỏ nhất ([Blueprint spec](https://render.com/docs/blueprint-spec)).

### 5.2 Tạo tài khoản Render

1. Vào <https://render.com> và bấm đăng ký (Sign up).
   Tài liệu Render ghi "Signing up is fast and free" nhưng không liệt kê các cách đăng ký, nên chọn cách nào hiện ra cũng được `[chưa kiểm]`.
2. Nên đăng ký bằng chính tài khoản GitHub: bước nối GitHub ở 5.3 sẽ gọn hơn `[chưa kiểm]`.
3. Xác nhận email nếu Render yêu cầu.

Thấy gì là đúng: vào được trang quản lý <https://dashboard.render.com> (Dashboard).

### 5.3 Nối GitHub và cho Render đọc kho

Làm theo [tài liệu nối GitHub](https://render.com/docs/github):

1. Trong Dashboard mở **Account Settings**, kéo xuống mục **Account Security**, ở **Git Deployment Credentials** bấm **Add credential** rồi chọn GitHub.
2. Đăng nhập GitHub và xác nhận quyền cho Render.
3. Render hoạt động như một ứng dụng GitHub (GitHub App).
   Mở <https://github.com/apps/render/installations/new> để cài hoặc chỉnh quyền.
   Ở mục **Repository access**, chắc chắn kho `House-renting-management` nằm trong danh sách được cho phép.

Thấy gì là đúng: ở bước 5.4, kho hiện trong danh sách để chọn.

Lưu ý quyền: kho `3T216/House-renting-management` nằm ở một **tài khoản cá nhân** (`3T216`, không phải tổ chức) và đang để chế độ công khai (kiểm bằng GitHub CLI ngày 19/12/2026).
Cài ứng dụng Render lên kho của người khác cần chính chủ tài khoản đó đồng ý, đây là quy tắc chung của GitHub `[chưa kiểm với Render]`.
Nếu bạn chỉ là thành viên nhóm, nhờ chủ kho làm bước này, hoặc fork kho về tài khoản của bạn rồi deploy từ bản fork (bản fork có `render.yaml` giống hệt).
Kho công khai nên Render có thể còn cho dựng từ địa chỉ kho công khai mà không cần cài ứng dụng GitHub `[chưa kiểm]`, tài liệu mục 12 không nói rõ với Blueprint.

### 5.4 Tạo Blueprint

Theo [tài liệu Blueprint](https://render.com/docs/infrastructure-as-code):

1. Trong Dashboard bấm **New**, rồi **Blueprint**.
2. Bấm **Connect** cạnh kho `House-renting-management`.
3. Điền tên cho Blueprint (ví dụ `nha-tro`) và chọn nhánh `main`.
   Mỗi lần đẩy mã lên nhánh này, Render cập nhật những gì đã đổi.
4. Ô **Blueprint Path** để trống: `render.yaml` nằm ở gốc kho, đúng chỗ Render tìm mặc định.
5. Render hiện trang liệt kê những gì sắp tạo.
   Danh sách nên có **một Web Service tên `nha-tro`**, gói `free`, vùng `singapore` (theo `render.yaml`) `[chưa kiểm giao diện]`.
   Nếu `render.yaml` có lỗi, trang này hiện chi tiết lỗi thay cho danh sách: sửa lỗi, đẩy lại lên GitHub, tải lại trang.
6. Bấm **Deploy Blueprint**.

Thấy gì là đúng: Render chuyển sang trang theo dõi, dịch vụ `nha-tro` bắt đầu dựng.
Không có ô nào đòi điền: `JWT_SECRET` tự sinh (`generateValue: true`), `PORT` do Render đặt (mặc định `10000`, theo [tài liệu dịch vụ web](https://render.com/docs/web-services)) và máy chủ đọc đúng biến này.

Nếu Render đòi nhập thẻ ở bước này, dừng lại: đó là dấu hiệu có dịch vụ nào đó đang ở gói trả phí.
Kiểm `render.yaml` có `plan: free` ở mọi dịch vụ.

Nội dung chính của blueprint:

| Mục | Giá trị | Vì sao |
|---|---|---|
| `runtime` | `docker` | Dùng đúng `Dockerfile` đã có |
| `plan` | `free` | Đủ cho bản demo, không mất tiền |
| `region` | `singapore` | Gần Việt Nam nhất. Không đổi được sau khi tạo ([Blueprint spec](https://render.com/docs/blueprint-spec)) |
| `healthCheckPath` | `/api/health` | Render biết bản mới đã sống |
| `autoDeploy` | `true` | Đẩy mã lên `main` là tự deploy lại. Tài liệu Render hiện ghi trường này là cũ (deprecated), thay bằng `autoDeployTrigger`. `[chưa kiểm]` Render còn nhận trường cũ hay không, xem mục 5.10 |
| `JWT_SECRET` | `generateValue: true` | Render sinh chuỗi ngẫu nhiên lần đầu, giữ cố định về sau |
| `AUTO_SEED`, `DEMO_MODE` | `"true"` | Bản demo cho người xem: có dữ liệu sẵn và nút đăng nhập nhanh |

### 5.5 Theo dõi quá trình dựng và log

1. Mở dịch vụ `nha-tro` trong Dashboard, vào trang **Deploys**, bấm vào lần deploy đang chạy để xem log dựng (từng tầng của `Dockerfile`).
2. Khi dựng xong, vào trang **Logs** để xem log chạy của ứng dụng ([tài liệu log](https://render.com/docs/logging)).
   Chọn chế độ xem trực tiếp (live tail) để thấy dòng mới ngay.

Thấy gì là đúng ở **Logs** khi ứng dụng lên:

```text
Đã áp dụng migration mới cho cơ sở dữ liệu.
Cơ sở dữ liệu còn trống: đã nạp dữ liệu mẫu.
Máy chủ đang chạy tại http://localhost:10000 (production)
```

Sau đó trạng thái lần deploy chuyển thành **Live** ([Your first Render deploy](https://render.com/docs/your-first-deploy)).
Các dòng trên là dòng thật của ảnh Docker chạy ở GitHub Actions (cổng 5000 ở đó, 10000 trên Render) `[CHƯA ĐO]` trên Render thật.
Thời gian dựng lần đầu trên Render chưa đo: bên GitHub Actions cả job dựng và chạy thử mất khoảng 44 giây.

Render chỉ coi bản mới là sống khi `/api/health` trả mã 2xx hoặc 3xx trong 5 giây, và chờ tối đa 15 phút, quá thời gian đó thì hủy lần deploy; bản cũ (nếu có) vẫn chạy tiếp ([tài liệu health check](https://render.com/docs/health-checks)).
Log được giữ 7 ngày với workspace gói Hobby ([tài liệu log](https://render.com/docs/logging)).

### 5.6 Mở đường dẫn

Địa chỉ nằm ở đầu trang của dịch vụ, dạng `https://<tên>.onrender.com`.
Tài liệu Render chỉ nói mỗi dịch vụ web có một địa chỉ con `onrender.com` riêng chứa tên dịch vụ, không nói rõ cách ghép ([tài liệu dịch vụ web](https://render.com/docs/web-services)).
Nên **sao chép địa chỉ từ trang dịch vụ**, đừng đoán.
Render tự lo HTTPS: trình duyệt vào bằng `https://`, Render chuyển tiếp vào ứng dụng bằng HTTP.

Lần mở đầu tiên sau khi dịch vụ ngủ sẽ chậm khoảng 1 phút và hiện trang chờ (mục 5.9).

### 5.7 Kiểm sau khi deploy

Làm đủ các việc sau, theo thứ tự.
Thay `<tên>` bằng địa chỉ thật.

| Việc | Thấy gì là đúng |
|---|---|
| Mở `https://<tên>.onrender.com/api/health` | `{"status":"OK","message":"House Renting Management API is running smoothly!", ...}` |
| Mở `https://<tên>.onrender.com/api/config` | `{"demoMode":true,"passwordMinLength":6}` |
| Mở `https://<tên>.onrender.com/` | Trang đăng nhập **NhaTro Manager**, có hai nút "Đăng nhập nhanh tài khoản mẫu" |
| Bấm nút Chủ Trọ Quản Lý | Vào trang **Tổng quan Dashboard**, có số liệu 6 tháng |
| Mở **Hóa đơn tiền phòng**, mở một hóa đơn, bấm **Tải PDF** | Tệp PDF mở được, tiếng Việt có dấu đủ |
| Mở một hóa đơn của khách (đăng nhập `hoang.nam@gmail.com` / `123456`), bấm thanh toán VietQR | Hiện mã QR (cần Internet) |
| Ở **Tổng quan Dashboard**, bấm **Xuất Excel năm ...** | Tải được tệp `.xlsx` |
| Ở một trang bên trong như `/landlord/rooms`, bấm tải lại trang (F5) | Vẫn hiện trang, không báo 404 |
| Mở **Logs** trên Render | Không có dòng lỗi 500 |

Cũng kiểm từ điện thoại dùng 4G, không dùng Wi-Fi nhà: để chắc địa chỉ mở được từ bên ngoài.

### 5.8 Cập nhật phiên bản và quay về bản cũ

**Cập nhật.**
`autoDeploy` bật, nên **đẩy mã lên nhánh `main` là Render tự dựng và deploy lại** ([tài liệu GitHub](https://render.com/docs/github)).
Quy trình:

1. Làm xong tính năng trên nhánh riêng, mở pull request, chờ CI (mục 9) báo xanh.
2. Gộp vào `main`.
3. Mở trang **Deploys** của dịch vụ, xem lần deploy mới đi qua các bước tới **Live**.

Muốn deploy tay: trang **Deploys**, nút **Manual Deploy**, chọn **Deploy latest commit**.
Chọn **Clear build cache & deploy** khi nghi bản dựng dùng lại bộ nhớ đệm cũ ([tài liệu deploy](https://render.com/docs/deploys)).
Nếu bản mới không qua được health check thì bản cũ vẫn chạy.
Ở gói miễn phí, mọi lần deploy đều làm dữ liệu quay về dữ liệu mẫu.

Khi file `render.yaml` đổi và được đẩy lên nhánh đã nối, Render tự đồng bộ cấu hình (Auto Sync, mặc định bật).
Muốn tự quyết thì tắt Auto Sync ở trang **Settings** của Blueprint rồi bấm **Manual sync** khi cần ([tài liệu Blueprint](https://render.com/docs/infrastructure-as-code)).

**Đổi biến môi trường.**
Vào dịch vụ, mở **Environment** ở thanh bên trái, bấm **Edit**, **Add variable** hoặc sửa dòng có sẵn.
Rồi chọn cách lưu ([tài liệu biến môi trường](https://render.com/docs/configure-environment-variables)):

| Lựa chọn | Việc xảy ra |
|---|---|
| **Save, rebuild, and deploy** | Dựng lại rồi deploy với biến mới |
| **Save and deploy** | Deploy lại bản đã dựng với biến mới |
| **Save only** | Chỉ lưu, giá trị mới có hiệu lực ở lần deploy kế tiếp |

Tài liệu không nói Blueprint đồng bộ có ghi đè giá trị bạn sửa ở Dashboard hay không `[chưa kiểm]`: nên sửa trong `render.yaml` rồi đẩy lên, để cấu hình luôn nằm trong mã.

**Quay về bản cũ** ([tài liệu rollback](https://render.com/docs/rollbacks)):

1. Mở trang **Deploys** của dịch vụ.
2. Tìm một lần deploy cũ đã thành công và bấm **Rollback**.
3. Ở trang xác nhận bấm **Rollback to this deploy**.

Render dựng một lần deploy **mới** từ sản phẩm dựng của lần cũ.
Lưu ý:

- Rollback từ Dashboard **tắt Auto Deploy** của dịch vụ.
  Sửa xong lỗi thì vào **Settings** bật lại, không thì đẩy mã mới lên `main` cũng không tự deploy.
- Rollback chỉ quay lại **mã**.
  Ổ đĩa không quay lại ("Disks retain state between all deploys and cannot be rolled back").
- Tài liệu không nói rõ rollback có dùng được cho gói miễn phí không, và chỉ quay lại được những lần deploy còn giữ sản phẩm dựng `[chưa kiểm]`.
- Bản cũ chạy trên cơ sở dữ liệu đã áp migration mới có thể lỗi.
  Với dữ liệu thật, đừng rollback sau khi một migration mới đã áp: sửa tiến lên.

Cách quay về luôn dùng được là tạo commit hoàn tác rồi đẩy lên:

```bash
git revert <mã-commit-lỗi>
git push origin main
```

### 5.9 Gói miễn phí hạn chế gì

Nguồn: [Deploy for Free](https://render.com/docs/free), tra ngày 19/12/2026.

```mermaid
stateDiagram-v2
    [*] --> Live : Deploy thành công
    Live --> Ngu : 15 phút không có truy cập
    Ngu --> BatLai : Có người mở đường dẫn
    BatLai --> Live : Khoảng 1 phút, dữ liệu mẫu nạp lại
    Live --> Live : Render có thể khởi động lại bất kỳ lúc nào
    state "Đang ngủ" as Ngu
    state "Đang bật lại" as BatLai
```

| Hạn chế | Chi tiết | Hệ quả với dự án |
|---|---|---|
| Tự ngủ | Ngủ khi 15 phút không có truy cập. Bật lại mất khoảng 1 phút, trình duyệt thấy trang chờ | Trước giờ thuyết trình mở trang trước vài phút |
| Giờ miễn phí | 750 giờ mỗi tháng cho mỗi workspace. Ngủ thì không tính giờ. Giờ thừa không cộng dồn sang tháng sau. Hết giờ thì các dịch vụ miễn phí bị tạm ngưng tới đầu tháng sau | Một dịch vụ chạy liền cả tháng 31 ngày hết 744 giờ. Ít khi hết vì dịch vụ hay ngủ |
| Không có ổ đĩa | Không gắn được ổ đĩa bền vững. Thay đổi trên hệ thống tệp mất khi ngủ, khởi động lại hay deploy lại | SQLite và ảnh biên lai mất. Dữ liệu mẫu tự nạp lại (`AUTO_SEED`) nên dịch vụ vẫn dùng xem thử được |
| Không có shell | Không có Shell trên Dashboard, không có SSH ([tài liệu SSH](https://render.com/docs/ssh)) | **Không chạy được `create-landlord`**: không tạo được chủ trọ ngoài dữ liệu mẫu |
| Khởi động lại bất kỳ lúc nào | Render có thể khởi động lại dịch vụ miễn phí | Có thể mất dữ liệu bạn đang thử giữa chừng |
| Chỉ một bản | Không mở rộng quá một bản chạy | Đủ cho một khu trọ |
| Không có lệnh chạy trước deploy | Lệnh "pre-deploy" chỉ có ở gói trả phí ([Blueprint spec](https://render.com/docs/blueprint-spec)) | Dự án không cần: máy chủ tự áp migration lúc khởi động |

Suy ra: **mọi thứ bạn nhập trên bản gói miễn phí đều có thể biến mất bất kỳ lúc nào**.
Đừng nhập dữ liệu thật ở đó.
Khi thuyết trình, nếu lỡ làm hỏng dữ liệu mẫu, khởi động lại dịch vụ (trang **Deploys**, **Manual Deploy**, **Deploy latest commit**) là có dữ liệu sạch.
Tài liệu Render không nói gói miễn phí có hỗ trợ runtime Docker hay không `[chưa kiểm]`: `render.yaml` dùng `runtime: docker` với `plan: free` và kết quả deploy thật chưa đo (mục 13).

### 5.10 Sự cố khi deploy

| Thấy gì | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Không thấy kho trong danh sách ở bước **Connect** | Render chưa được phép đọc kho | Mở <https://github.com/apps/render/installations/new>, mục **Repository access** thêm kho vào (mục 5.3) |
| Trang Blueprint hiện chi tiết lỗi thay cho danh sách tài nguyên | `render.yaml` sai cú pháp hoặc sai trường | Đọc chi tiết lỗi, sửa `render.yaml`, đẩy lại lên GitHub, tải lại trang |
| Render đòi nhập thẻ | Có dịch vụ ở gói trả phí. Bỏ trống `plan` thì mặc định là gói trả phí | Kiểm `plan: free` ở mọi dịch vụ trong `render.yaml` |
| Cảnh báo trường `autoDeploy` đã cũ `[chưa gặp]` | Tài liệu Render ghi `autoDeploy` đã bị thay bằng `autoDeployTrigger` | Nếu Render báo lỗi hoặc không tự deploy, đổi `autoDeploy: true` thành `autoDeployTrigger: commit` rồi đẩy lên |
| Dựng lỗi ở `npm ci` hoặc một tầng của `Dockerfile` | Thiếu hoặc lệch `package-lock.json`, hoặc lỗi mạng khi tải thư viện | Đọc log dựng (**Deploys**). Xem job Docker ở GitHub Actions: nếu cũng đỏ thì lỗi ở mã, nếu xanh thì thử **Clear build cache & deploy** |
| Deploy chạy lâu rồi bị hủy sau khoảng 15 phút | Health check `/api/health` không đạt | Mở **Logs**, tìm dòng `Không khởi động được máy chủ`. Dưới đây là hai nguyên nhân hay gặp |
| Log: `Không khởi động được máy chủ: Thiếu JWT_SECRET ...` | Biến `JWT_SECRET` bị xóa hoặc trống | **Environment**, thêm `JWT_SECRET` là một chuỗi ngẫu nhiên dài (mục 2), **Save and deploy** |
| Log: `Không áp dụng được migration ...` | Cơ sở dữ liệu có sẵn không khớp migration (thường gặp ở gói trả phí đã có dữ liệu cũ) | Đọc nội dung lỗi in kèm. Không xóa ổ đĩa khi chưa sao lưu (mục 8) |
| Mở đường dẫn rất lâu, thấy trang chờ của Render | Dịch vụ đang ngủ và bật lại | Chờ khoảng 1 phút, bình thường (mục 5.9) |
| Không có nút đăng nhập nhanh | `DEMO_MODE` không phải `"true"` | **Environment**, đặt `DEMO_MODE` là `true`, lưu và deploy |
| Dữ liệu đã nhập biến mất | Gói miễn phí không có ổ đĩa | Bình thường. Muốn giữ thì mục 6 |
| Dịch vụ bị tạm ngưng, Dashboard báo hết giờ hoặc băng thông | Dùng hết 750 giờ hoặc hết băng thông ra ngoài của tháng | Chờ sang tháng sau, hoặc đổi sang gói trả phí ([Deploy for Free](https://render.com/docs/free)) |
| Mã QR không hiện | Ảnh QR tải từ `img.vietqr.io`, cần Internet | Kiểm mạng. Hóa đơn vẫn có thông tin chuyển khoản để gõ tay |
| Trang mở được nhưng mọi thao tác báo lỗi | Ứng dụng chết sau khi lên | **Logs** tìm dòng lỗi. Khởi động lại bằng **Manual Deploy** |

## 6. Đổi sang gói trả phí để giữ dữ liệu

Muốn dữ liệu còn lại sau khi khởi động lại, cần **hai thứ cùng lúc**: gói trả phí và một ổ đĩa bền vững gắn vào `/var/data`.
Ổ đĩa chỉ gắn được vào dịch vụ trả phí ([tài liệu ổ đĩa](https://render.com/docs/disks)).

Gói trả phí nhỏ nhất, theo [bảng giá](https://render.com/pricing) và [thông báo đổi tên gói](https://render.com/docs/compute-plans-update) (tra 19/12/2026):

| Mục | Giá trị |
|---|---|
| Gói | `starter` (tên mới là `0.5c-512mb`, 0,5 CPU, 512 MB RAM). Tên cũ vẫn dùng được trong Blueprint theo thông báo của Render |
| Giá gói | 7 USD mỗi tháng |
| Ổ đĩa | 0,25 USD mỗi GB mỗi tháng. 1 GB là đủ cho một khu trọ |
| Tổng | Khoảng 7,25 USD mỗi tháng, chưa tính thuế và phí thanh toán |

Giá có thể đổi: xem trang giá của Render trước khi quyết.
Gói trả phí cần có phương thức thanh toán trong tài khoản.

Cách làm, theo kiểu Blueprint: sửa `render.yaml`, đổi `plan` và thêm khối `disk` cùng cấp với `plan`:

```yaml
    plan: starter
    disk:
      name: nha-tro-data
      mountPath: /var/data
      sizeGB: 1
```

Đẩy lên `main`.
Blueprint ở chế độ Auto Sync sẽ cập nhật dịch vụ `[chưa kiểm]` nó đòi nhập thẻ ở lúc nào.
Cách khác là đổi gói ngay trên Dashboard: mở dịch vụ, vào **Settings**, tìm chỗ đổi gói (compute plan), và thêm ổ đĩa ở trang **Disks**.
Cách này dễ làm cấu hình trên Dashboard lệch khỏi `render.yaml`, nên ưu tiên sửa tệp.

Hệ quả cần biết ([tài liệu ổ đĩa](https://render.com/docs/disks), [Blueprint spec](https://render.com/docs/blueprint-spec)):

- Chỉ dữ liệu dưới đường dẫn gắn ổ (`/var/data`) mới được giữ qua các lần deploy và khởi động lại.
- **Có ổ đĩa thì chỉ chạy được một bản**, không mở rộng ra nhiều bản.
- **Có ổ đĩa thì deploy không còn "không gián đoạn"**: Render tắt bản cũ rồi mới bật bản mới, nên mỗi lần deploy ngắt vài giây.
  Với một khu trọ thì chấp nhận được.
- Chỉ tăng được dung lượng ổ, không giảm được.
- Muốn chạy nhiều bản phải chuyển sang cơ sở dữ liệu máy chủ (PostgreSQL), việc này nằm ngoài phạm vi đồ án.
- Dịch vụ trả phí có Shell và SSH ([tài liệu SSH](https://render.com/docs/ssh)).
  Cần Shell để tạo chủ trọ (mục 7) và sao lưu (mục 8).
- Việc tự ngủ sau 15 phút mà tài liệu nêu là hạn chế của gói miễn phí ([Deploy for Free](https://render.com/docs/free)).
  Tài liệu không nói rõ gói trả phí có ngủ hay không `[chưa kiểm]`, nhưng không có lý do để nghĩ nó ngủ.

**Dữ liệu từ gói miễn phí không tự chuyển sang.**
Ổ đĩa mới còn trống, nên lần khởi động đầu ở gói trả phí chạy giống một máy mới tinh.
Nếu `AUTO_SEED` còn bật, nó nạp dữ liệu mẫu **vào ổ đĩa bền vững**.
Nếu bạn định dùng thật, đọc mục 7 **trước** khi bật gói trả phí.

## 7. Chạy thật, không dùng dữ liệu mẫu

Mục này dành cho người dùng thật: chủ trọ nhập khu trọ của mình, không có tài khoản mẫu mật khẩu công khai.
Cần gói trả phí kèm ổ đĩa (mục 6), vì:

- gói miễn phí mất dữ liệu (mục 5.9);
- gói miễn phí **không có Shell**, nên không chạy được lệnh tạo chủ trọ ([Deploy for Free](https://render.com/docs/free), [SSH và Shell](https://render.com/docs/ssh)).
  Tắt `AUTO_SEED` ở gói miễn phí thì ứng dụng lên với cơ sở dữ liệu trống, không có tài khoản nào, và đăng ký công khai chỉ tạo khách thuê: không đăng nhập vào quản trị được.

**Thứ tự rất quan trọng.**
Tắt dữ liệu mẫu **trước** lần khởi động đầu tiên có ổ đĩa.
Nếu dữ liệu mẫu đã nạp vào ổ đĩa, tắt `AUTO_SEED` sau đó **không xóa** chúng: các tài khoản mẫu (`admin@gmail.com` / `admin123`, khách `123456`) vẫn nằm trong cơ sở dữ liệu với mật khẩu ai cũng biết.

### Bước 1: tắt dữ liệu mẫu và nút đăng nhập nhanh

Trong `render.yaml`, đổi hai biến thành `"false"`:

```yaml
      - key: AUTO_SEED
        value: "false"
      - key: DEMO_MODE
        value: "false"
```

Kèm đơn giá và tài khoản ngân hàng thật nếu muốn (chỉ có tác dụng lần đầu, sau đó sửa ở trang **Cài đặt**):

```yaml
      - key: BANK_ACCOUNT_NO
        value: "<số tài khoản của bạn>"
      - key: BANK_ACCOUNT_NAME
        value: "<TÊN CHỦ TÀI KHOẢN KHÔNG DẤU>"
```

Đẩy lên `main`, chờ deploy xong.
Thấy gì là đúng ở **Logs**: có `Đã áp dụng migration mới cho cơ sở dữ liệu.` và **không** có dòng `đã nạp dữ liệu mẫu`.

### Bước 2: tạo tài khoản chủ trọ

Hệ thống chỉ có **một** chủ trọ, và không có API tự đăng ký chủ trọ (đăng ký công khai chỉ tạo khách thuê).
Có lệnh riêng `create-landlord` (`server/tools/create-landlord.js`), đã nằm trong ảnh Docker.

Mở **Shell** của dịch vụ trên Dashboard (trang **Shell**, [tài liệu SSH](https://render.com/docs/ssh)), rồi chạy:

```bash
cd /app/server
DATABASE_URL=file:/var/data/house.db node tools/create-landlord.js --email chu@vidu.vn --name "Nguyễn Văn A"
```

Thấy gì là đúng:

```text
Đã tạo tài khoản chủ trọ chu@vidu.vn.
Mật khẩu (chỉ hiện một lần): <mật khẩu ngẫu nhiên>
```

Ghi mật khẩu lại ngay: nó chỉ hiện một lần.
Muốn tự chọn mật khẩu (tối thiểu 6 ký tự) thì thêm `LANDLORD_PASSWORD='...'` ngay trước `node`:

```bash
LANDLORD_PASSWORD='mat-khau-cua-ban' DATABASE_URL=file:/var/data/house.db node tools/create-landlord.js --email chu@vidu.vn --name "Nguyễn Văn A"
```

Ghi chú:

- Đã thử lệnh này trên máy (bash, PowerShell, cmd, cơ sở dữ liệu trống, tên có dấu) và có test tự động `server/test/create-landlord.test.js`.
  Job Docker ở GitHub Actions chạy `docker exec nha-tro node tools/create-landlord.js --reset-password` trong container.
- **Chưa thử trong Shell của Render** `[CHƯA ĐO]`.
  Hai chỗ chưa chắc: thư mục làm việc ban đầu của Shell (nên có sẵn `cd /app/server`, là `WORKDIR` của ảnh) và Shell có sẵn các biến môi trường của dịch vụ hay không (nên gõ rõ `DATABASE_URL=...` ngay trước lệnh cho chắc).
- Email lạ hoặc mật khẩu ngắn hơn 6 ký tự thì lệnh in lý do và không tạo gì.
- Đã có chủ trọ rồi thì lệnh từ chối và gợi ý `--reset-password`.
- Docker trên máy: `docker exec -it nha-tro node tools/create-landlord.js --email ... --name "..."`.
- Quên mật khẩu chủ trọ: `node tools/create-landlord.js --reset-password` (cùng cách gõ như trên, thêm `DATABASE_URL`).

### Bước 3: đăng nhập và thiết lập

1. Vào địa chỉ của dịch vụ, đăng nhập bằng email và mật khẩu vừa tạo.
   Vào **Thông tin cá nhân** để đổi mật khẩu.
2. Vào **Cài đặt**: nhập đơn giá điện, nước, internet, rác và tài khoản ngân hàng nhận tiền (để sinh mã QR).
3. Vào **Sơ đồ phòng**: thêm từng phòng.
4. Khách thuê tự đăng ký ở trang đăng nhập, hoặc chủ trọ tạo ở **Khách thuê**.
5. Chủ trọ lập hợp đồng ở **Hợp đồng thuê**.
   Từ đây theo vòng ở [`nghiep-vu.md`](nghiep-vu.md).

### Nếu đã lỡ nạp dữ liệu mẫu vào ổ đĩa

Cách sạch nhất là xóa tệp cơ sở dữ liệu rồi để máy chủ tạo lại.
**Việc này xóa toàn bộ dữ liệu**, nên chỉ làm khi chưa có dữ liệu thật hoặc đã sao lưu (mục 8).
Trong Shell:

```bash
rm /var/data/house.db
rm -r /var/data/uploads
```

Rồi **khởi động lại ngay** dịch vụ (trang **Deploys**, **Manual Deploy**, **Deploy latest commit**): tiến trình đang chạy vẫn giữ tệp cũ đã bị xóa cho tới lúc khởi động lại.
Máy chủ mới lên sẽ tạo cơ sở dữ liệu trống (với `AUTO_SEED` đã tắt), rồi làm lại Bước 2.
`[CHƯA ĐO]` trên Render thật.

## 8. Sao lưu và phục hồi

Cần giữ hai thứ trong `/var/data` (hoặc trong `server/prisma` và `server/uploads` khi chạy trên máy):

- tệp cơ sở dữ liệu `house.db` (khi chạy trên máy là `server/prisma/dev.db`);
- thư mục ảnh biên lai `uploads/proofs`.

### Sao lưu tự động của Render: chụp ảnh ổ đĩa

Render chụp ảnh ổ đĩa (snapshot) **mỗi 24 giờ**, giữ **7 ngày**, lưu cùng vùng với dịch vụ.
Khôi phục ở trang **Disk** của dịch vụ, và chỉ khôi phục được **cả ổ**; mọi thay đổi sau thời điểm chụp mất ([tài liệu ổ đĩa](https://render.com/docs/disks)).
Tài liệu không nói riêng về SQLite, và khuyên không dùng khôi phục ổ đĩa cho cơ sở dữ liệu tự chạy (MySQL, MongoDB) vì có thể hỏng: coi đây là lớp bảo hiểm phụ.
`[CHƯA ĐO]`: chưa thử khôi phục trên tài khoản thật.

### Sao lưu tự làm, nhất quán

Chép tệp SQLite khi máy chủ đang ghi có thể ra một tệp dở dang.
Dùng `VACUUM INTO` để SQLite tự ghi ra một bản sao nhất quán, an toàn ngay cả khi máy chủ đang chạy.
Trong Shell của Render (hoặc `docker exec`):

```bash
cd /app/server
mkdir -p /var/data/backups
DATABASE_URL=file:/var/data/house.db node -e "import('@prisma/client').then(async ({ PrismaClient }) => { const p = new PrismaClient(); await p.\$executeRawUnsafe(\"VACUUM INTO '/var/data/backups/house-$(date +%F-%H%M).db'\"); await p.\$disconnect(); })"
tar czf /var/data/backups/anh-bien-lai-$(date +%F-%H%M).tgz -C /var/data uploads
ls -la /var/data/backups
```

Thấy gì là đúng: `ls` liệt kê một tệp `house-YYYY-MM-DD-HHMM.db` và một tệp `.tgz`.
Tên tệp có cả giờ phút, vì `VACUUM INTO` từ chối ghi đè tệp có sẵn và báo `output file already exists`.

Đã thử lệnh `VACUUM INTO` này trên bản clone ở máy Windows (bản sao có đủ 16 hóa đơn như bản gốc).
Chưa chạy trong Shell của Render, và lệnh `tar` chưa chạy ở đâu `[CHƯA ĐO]`.
Nếu chưa có ảnh biên lai nào được nộp thì thư mục `uploads` có thể chưa tồn tại và `tar` báo lỗi: bình thường.

**Bản sao nằm trên cùng ổ đĩa** nên chỉ cứu được lỗi thao tác (xóa nhầm, sửa nhầm), không cứu được khi mất cả ổ.
Muốn an toàn hơn, chép bản sao ra ngoài.
Dịch vụ trả phí có SSH nên dùng được `scp` `[chưa kiểm]` ([tài liệu SSH](https://render.com/docs/ssh)); Docker trên máy thì `docker cp nha-tro:/var/data/backups ./sao-luu`.

### Phục hồi

1. Chọn bản sao (`ls /var/data/backups`).
2. Làm lúc không ai dùng.
   Chép bản sao đè lên tệp cơ sở dữ liệu:

   ```bash
   cp /var/data/backups/house-2026-12-19-0900.db /var/data/house.db
   tar xzf /var/data/backups/anh-bien-lai-2026-12-19-0900.tgz -C /var/data
   ```

3. **Khởi động lại ngay** dịch vụ (**Manual Deploy**, **Deploy latest commit**), để máy chủ mở lại tệp mới.

Đã thử bước chép đè với máy chủ **đã tắt** trên máy Windows: xóa hết hóa đơn rồi chép bản sao về, đủ 16 hóa đơn trở lại.
Chép đè lúc máy chủ **đang chạy** trên Render chưa thử `[CHƯA ĐO]` và không có gì bảo đảm an toàn: giữ khoảng cách giữa `cp` và khởi động lại càng ngắn càng tốt.
Muốn chắc hơn, phục hồi bằng ảnh ổ đĩa của Render (mục trên) hoặc thử trước trên bản sao thử.

### Khi chạy trên máy (không Docker)

Tắt máy chủ (`Ctrl+C`), rồi chép tệp `server/prisma/dev.db` và thư mục `server/uploads/proofs` sang nơi khác.
Phục hồi: tắt máy chủ, chép đè lại.
Với Docker: `docker stop nha-tro` trước rồi mới sao lưu volume.

### Báo cáo Excel không phải bản sao lưu

Nút **Xuất Excel năm ...** ở trang **Tổng quan** cho tệp có ba trang tính: doanh thu theo tháng, hóa đơn và chi phí của năm đó.
Tệp không chứa hợp đồng, khách thuê, chỉ số công tơ, phản ánh hay ảnh biên lai, nên không thay được bản sao lưu.

## 9. Kiểm tra tự động (CI)

`.github/workflows/ci.yml` chạy mỗi lần đẩy mã lên `main`, mỗi pull request, và khi bấm chạy tay:

| Job | Việc | Cách |
|---|---|---|
| Máy chủ, test | `npm ci`, rồi `npm test` trong `server` | Ma trận Node **20** và **22**, `ubuntu-latest` |
| Giao diện, build | `npm ci`, rồi `npm run build` trong `client` | Ma trận Node **20** và **22** |
| Ảnh Docker, dựng và chạy thử | Dựng ảnh từ `Dockerfile`, chạy với dữ liệu mẫu, gọi thử như người dùng | Gồm: giao diện `/login`, đăng nhập, danh sách hóa đơn, PDF (kiểm đầu tệp `%PDF-`), `create-landlord --reset-password` rồi khởi động lại container, mật khẩu cũ không còn dùng được, số hóa đơn trước và sau khi khởi động lại bằng nhau |

Đẩy mã mới lên cùng nhánh thì lượt chạy cũ đang dở bị hủy.
Quyền của workflow chỉ là đọc mã (`contents: read`).

`npm test` không cần tệp `.env` và không đụng `server/prisma/dev.db`: mỗi tệp test chạy trong một tiến trình riêng với một cơ sở dữ liệu SQLite tạm tạo từ migration.

Xem kết quả: tab **Actions** của kho trên GitHub, hoặc `gh run list` nếu đã cài GitHub CLI.
Lượt chạy ngày 19/12/2026 trên commit `3c297fe` (`ci: build the Docker image and smoke-test it end to end`): cả năm job đạt, trong đó job Docker mất 44 giây và in `Hóa đơn trước 16, sau khởi động lại 16` ([lượt chạy 50452998117](https://github.com/3T216/House-renting-management/actions/runs/50452998117)).

## 10. Vận hành

**Tạo tài khoản chủ trọ đầu tiên khi không dùng dữ liệu mẫu.**
Dùng lệnh `create-landlord`, xem mục 7.
Trước đây phải nạp dữ liệu mẫu rồi đổi mật khẩu, nay không cần.

**Sao lưu.** Mục 8.

**Cập nhật phiên bản.**
Đẩy mã mới lên `main`: Render tự dựng lại (mục 5.8).
Migration mới được áp tự động lúc khởi động, dữ liệu cũ giữ nguyên (khi có ổ đĩa).
Migration đã áp không được sửa lại.
Muốn đổi cấu trúc thì thêm migration mới (`npm --prefix server run db:migrate -- --name ten-migration` ở máy dev).

**Xem log.**
Máy chủ ghi log ra đầu ra chuẩn.
Render hiện ở trang **Logs** (mục 5.5), Docker dùng `docker logs`.
Lỗi 500 chỉ có chi tiết ở log, người dùng chỉ thấy câu chung.

**Health check.**
`GET /api/health` trả `{"status":"OK", ...}`.
Sau khi deploy xong, nếu health check lỗi liên tục 15 giây Render tạm ngừng đưa lưu lượng vào bản đó, lỗi 60 giây thì tự khởi động lại ([tài liệu health check](https://render.com/docs/health-checks)).

**Múi giờ.**
Ngày giờ nghiệp vụ tính theo giờ Việt Nam (UTC+7) trong mã, không phụ thuộc múi giờ của máy chủ, nên container chạy UTC vẫn đúng.

## 11. Danh sách kiểm trước buổi bảo vệ

Làm theo thứ tự thời gian.

**Một ngày trước:**

- [ ] `git log origin/main..HEAD` không còn commit nào chưa đẩy.
  Lượt CI trên `main` gần nhất xanh (tab **Actions**).
- [ ] Mở đường dẫn Render, làm đủ bảng ở mục 5.7 (đăng nhập hai vai trò, PDF, mã QR, Excel, tải lại trang con).
- [ ] Làm thử cả [kịch bản demo](kich-ban-demo.md) một lượt, ghi lại chỗ nào chậm hoặc lỗi.
- [ ] Mở thử từ điện thoại dùng 4G.
- [ ] Trang **Dashboard** của Render: dịch vụ không bị tạm ngưng (hết giờ miễn phí).
- [ ] Chuẩn bị **phương án dự phòng chạy ngay trên laptop** không cần mạng nội bộ: `npm run db:reset` rồi `npm run dev` ([`chay-local.md`](chay-local.md)).
  Có mạng thì mới hiện mã QR.
- [ ] Có sẵn ảnh JPG hoặc PNG bất kỳ để làm ảnh biên lai.
- [ ] Biết cách quay về bản cũ (mục 5.8) và chuẩn bị sẵn số commit của bản chạy tốt.

**Buổi sáng hôm bảo vệ:**

- [ ] **Không đẩy mã mới lên `main`** từ lúc này: mỗi lần đẩy là một lần deploy, dữ liệu về mẫu và dịch vụ chập chờn.
  Nếu cần, tạm tắt Auto Deploy.
- [ ] Nếu mạng ở phòng bảo vệ yếu, chuẩn bị điểm phát Wi-Fi từ điện thoại.

**30 đến 10 phút trước:**

- [ ] Mở `https://<tên>.onrender.com/api/health` để **đánh thức** dịch vụ (ngủ sau 15 phút không ai truy cập, bật lại mất khoảng 1 phút).
- [ ] **Đưa dữ liệu về sạch**: trang **Deploys**, **Manual Deploy**, **Deploy latest commit**.
  Dữ liệu mẫu nạp lại, mọi thao tác thử hôm trước biến mất (gói miễn phí).
  Chờ tới khi **Live**.
- [ ] Mở hai cửa sổ (một ẩn danh): một Chủ trọ, một Khách thuê.
- [ ] Mở sẵn trang **Tổng quan** để tải lên nhanh khi bắt đầu.
- [ ] Mở tab **Logs** của Render ở máy phụ, để nếu có lỗi 500 thì thấy ngay.

**Trong lúc trình bày:**

- [ ] Khoảng 15 phút không có truy cập thì dịch vụ ngủ: nếu có đoạn nói dài, trước khi nói tiếp hãy bấm một thao tác để kiểm tra dịch vụ còn tỉnh.
- [ ] Nếu dữ liệu bị hỏng giữa chừng: chạy lại từ bước "Đưa dữ liệu về sạch", hoặc chuyển sang laptop dự phòng.
- [ ] Nói thẳng các giới hạn đã biết (mục "Những chỗ hệ thống chưa làm" ở [`nghiep-vu.md`](nghiep-vu.md#8-những-chỗ-hệ-thống-chưa-làm-nói-thẳng-khi-thuyết-trình)) và nói gói miễn phí không giữ dữ liệu: đây là bản demo.

## 12. Tài liệu Render đã tra

Tra ngày 19/12/2026 trên trang chính thức.
Mỗi mục nêu điều lấy từ trang đó.
Trang tài liệu và giá của Render đổi thường xuyên: khi làm thật, đọc lại bản mới.

| Trang | Điều lấy |
|---|---|
| [Deploy for Free](https://render.com/docs/free) | Ngủ sau 15 phút không có truy cập, bật lại khoảng 1 phút. 750 giờ miễn phí mỗi tháng mỗi workspace, không cộng dồn, hết thì tạm ngưng. Không ổ đĩa, không Shell hay SSH, không mở rộng quá một bản. Render có thể khởi động lại bất kỳ lúc nào |
| [Blueprint spec](https://render.com/docs/blueprint-spec) | Trường `runtime`, `plan` (`free` hợp lệ), `region` (không đổi được sau khi tạo), `healthCheckPath`, `disk`. `autoDeploy` đã cũ, thay bằng `autoDeployTrigger`. Bỏ trống `plan` thì mặc định `0.5c-512mb`. `preDeployCommand` chỉ gói trả phí. `generateValue: true` sinh giá trị ngẫu nhiên |
| [Blueprint, hạ tầng bằng mã](https://render.com/docs/infrastructure-as-code) | Các bước **New, Blueprint**, **Connect**, tên và nhánh, **Blueprint Path**, **Deploy Blueprint**. Auto Sync mặc định bật, **Manual sync** |
| [Nối GitHub](https://render.com/docs/github) | Thêm thông tin xác thực Git ở **Account Settings**. Cài Render GitHub App ở `github.com/apps/render/installations/new`, mục **Repository access**. Đẩy lên nhánh đã nối thì tự deploy lại |
| [Your first Render deploy](https://render.com/docs/your-first-deploy) | Các bước tạo dịch vụ web gói Free, trạng thái **Live**. "No payment is required" cho hướng dẫn dùng tài nguyên miễn phí |
| [Dịch vụ web](https://render.com/docs/web-services) | Phải nghe cổng trên `0.0.0.0`. `PORT` mặc định `10000`. Mỗi dịch vụ có địa chỉ con `onrender.com`. Load balancer của Render kết thúc HTTPS rồi chuyển vào bằng HTTP |
| [Health checks](https://render.com/docs/health-checks) | Mã 2xx hoặc 3xx trong 5 giây là đạt. Chờ tối đa 15 phút, quá thì hủy deploy, bản cũ vẫn chạy. Lỗi 15 giây thì ngừng đưa lưu lượng vào, 60 giây thì khởi động lại |
| [Deploys](https://render.com/docs/deploys) | Menu **Manual Deploy**: **Deploy latest commit**, **Clear build cache & deploy**, **Deploy a specific commit** (tắt tự deploy). Dựng lỗi thì deploy hỏng, bản cũ chạy tiếp |
| [Rollbacks](https://render.com/docs/rollbacks) | **Deploys**, **Rollback**, **Rollback to this deploy**. Tắt Auto Deploy. Ổ đĩa không quay lại. Chỉ quay lại những lần deploy còn giữ sản phẩm dựng |
| [Logs](https://render.com/docs/logging) | Trang **Logs** của dịch vụ, xem trực tiếp (live tail). Giữ 7 ngày ở gói Hobby |
| [Biến môi trường](https://render.com/docs/configure-environment-variables) | **Environment**, **Edit**, **Add variable**, ba cách lưu |
| [SSH và Shell](https://render.com/docs/ssh) | Dịch vụ web trả phí có Shell và SSH, dịch vụ web miễn phí không có cả hai |
| [Ổ đĩa](https://render.com/docs/disks) | Chỉ dịch vụ trả phí. Chỉ dữ liệu dưới đường dẫn gắn ổ được giữ. Một bản duy nhất. Tắt deploy không gián đoạn. Snapshot 24 giờ giữ 7 ngày, khôi phục cả ổ ở trang **Disk** |
| [Đổi tên gói](https://render.com/docs/compute-plans-update) | Từ 26/08/2026: `starter` thành `0.5c-512mb`. Tên cũ vẫn được hỗ trợ ở mọi công cụ, kể cả Blueprint. Không đổi giá |
| [Bảng giá](https://render.com/pricing) | Gói `0.5c-512mb` 7 USD mỗi tháng. Ổ đĩa 0,25 USD mỗi GB mỗi tháng |
| [Docker](https://render.com/docs/docker) | Dựng từ `Dockerfile` trong kho bằng BuildKit, có bộ đệm tầng. **Không nói** gói miễn phí có hỗ trợ Docker hay không, và không nhắc `HEALTHCHECK` trong `Dockerfile` |

Những điều tài liệu **không** nói rõ, nên chưa chắc: Render có còn nhận trường `autoDeploy` cũ hay không, Blueprint đồng bộ có ghi đè biến sửa ở Dashboard không, rollback có dùng được cho gói miễn phí không, Shell của Render mở ở thư mục nào và có sẵn biến môi trường của dịch vụ không.

## 13. Đã kiểm chứng gì, chưa kiểm chứng gì

Mốc đo: 19/12/2026, máy Windows 11, Node 22.23.1, npm 10.9.8, mã chạy ở commit `3c297fe` (các commit sau đó chỉ sửa tài liệu).
Không dùng Docker trên máy này vì kho ảnh của Docker Desktop nằm ở ổ C, mà việc này được dặn không ghi ổ C.

| Hạng mục | Kết quả | Cách đo |
|---|---|---|
| Bộ test máy chủ | Đạt hết 205/205 | `npm test` trên bản clone mới, Node 22, khoảng 60 giây |
| Test và build trên Node 20 và 22 | Đạt | GitHub Actions, lượt 50452998117 trên `3c297fe`: 2 job test, 2 job build đều xanh |
| `docker build` và chạy ảnh trong Linux | **Đạt** trên GitHub Actions | Job "Ảnh Docker, dựng và chạy thử" xanh trong 44 giây: giao diện, đăng nhập, danh sách hóa đơn, PDF, `create-landlord --reset-password`, khởi động lại giữ dữ liệu (16 hóa đơn trước và sau). Trước đây mục này ghi `[CHƯA ĐO]`, nay đã đo |
| Docker trên máy Windows của người viết | `[CHƯA ĐO]` | Không dùng Docker ở máy này. Các lệnh `docker` trong tài liệu lấy từ `Dockerfile`, `README.md` và job CI |
| Chạy `npm run setup`, `dev`, `build`, `start` trên bản clone mới | Đạt | Làm theo [`chay-local.md`](chay-local.md), xem mục 14 của tài liệu đó |
| Migration không lệch với `schema.prisma` | Không có khác biệt | `prisma migrate diff` giữa cơ sở dữ liệu sau `migrate deploy` và schema (đo trước đó ngày 19/12/2026) |
| Máy chủ khởi động thật | Đạt | `server/test/startup.test.js` chạy `node src/server.js` ở cổng thử, kiểm cả ca lỗi |
| Lệnh `create-landlord` | Đạt trên máy | Cơ sở dữ liệu trống, từ bash, PowerShell, cmd; thêm chủ trọ thứ hai bị từ chối; mật khẩu ngắn bị từ chối. Trong container: job CI chạy `--reset-password` |
| Sao lưu bằng `VACUUM INTO` qua Prisma | Đạt trên máy | Bản sao có đủ dữ liệu (16 hóa đơn). Chạy lại cùng tên báo `output file already exists` |
| Phục hồi bằng chép tệp lúc máy chủ tắt | Đạt trên máy | Xóa hết hóa đơn, chép bản sao đè lên, đủ 16 hóa đơn |
| Chạy trên Render thật (Blueprint, health check, gói miễn phí) | `[CHƯA ĐO]` | Chưa có tài khoản Render để thử. Các bước ở mục 5 viết theo tài liệu chính thức tra ngày 19/12/2026 |
| Runtime Docker ở gói miễn phí của Render | `[CHƯA ĐO]` | Tài liệu Render không nói rõ |
| Container chạy `root` ghi được vào ổ đĩa Render | `[CHƯA ĐO]` | Lập luận từ tài liệu, chưa thử |
| `create-landlord`, `VACUUM INTO`, `tar`, `cp` trong Shell của Render | `[CHƯA ĐO]` | Cần dịch vụ trả phí có Shell |
| Khôi phục ảnh ổ đĩa của Render | `[CHƯA ĐO]` | Chưa có tài khoản |
| Trường `autoDeploy` của `render.yaml` còn được Render nhận | `[CHƯA ĐO]` | Tài liệu ghi trường này đã cũ, thay bằng `autoDeployTrigger` |
