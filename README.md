# ShotDropVN

Hệ thống **trả ảnh sự kiện & studio theo thời gian thực (Live Photo Delivery)** giúp nhiếp ảnh gia đồng bộ ảnh từ máy ảnh (qua cáp/Hub USB OTG) hoặc từ thư viện điện thoại lên đám mây và phát hành ngay **mã QR** để khách mời quét xem, tải ảnh trực tiếp trên web.

<p align="center">
  <img src="./docs/screenshots/01-qr-live.png" width="31%" alt="01 - Giao ảnh sự kiện qua mã QR tức thì" />
  <img src="./docs/screenshots/02-otg-tether.png" width="31%" alt="02 - Cắm cáp USB OTG chụp là tự đẩy ảnh" />
  <img src="./docs/screenshots/03-wifi-ftp.png" width="31%" alt="03 - Đẩy ảnh không dây qua Wi-Fi FTP" />
</p>
<p align="center">
  <img src="./docs/screenshots/04-uploaded-grid.png" width="31%" alt="04 - Kiểm soát và tách album QR trong 1 chạm" />
  <img src="./docs/screenshots/05-connection-guide.png" width="31%" alt="05 - Hướng dẫn chi tiết cho từng dòng Canon" />
  <img src="./docs/screenshots/06-duo-workflow.png" width="31%" alt="06 - Chụp đa phiên QR và đồng bộ Desktop" />
</p>

### Bộ ảnh giao diện Web (Guest Photo Gallery & Studio Dashboard — ShipFrame)

<p align="center">
  <img src="./docs/screenshots/web-01-live-gallery.png" width="32%" alt="Web 01 - Album QR trực tiếp trên trình duyệt" />
  <img src="./docs/screenshots/web-02-lightbox-filter.png" width="32%" alt="Web 02 - Lọc thời gian chụp và Lightbox sắc nét" />
  <img src="./docs/screenshots/web-03-studio-home.png" width="32%" alt="Web 03 - Quản lý phiên chụp và cài đặt ứng dụng" />
</p>

### Bộ ảnh giao diện Desktop (Tauri macOS 2-Way Sync & Canon FTP — ShipFrame)

<p align="center">
  <img src="./docs/screenshots/desktop-01-two-way-sync.png" width="32%" alt="Desktop 01 - Đồng bộ 2 chiều tự động vào thư mục Mac" />
  <img src="./docs/screenshots/desktop-02-ftp-qr-studio.png" width="32%" alt="Desktop 02 - Máy chủ Canon FTP và mã QR lịch chụp" />
  <img src="./docs/screenshots/desktop-03-pro-sepay.png" width="32%" alt="Desktop 03 - Nâng cấp ShotDrop Pro tự động qua SePay" />
</p>

---

## 1. Tổng quan, cấu trúc các phần & mục đích sử dụng

### Mục đích sử dụng
- Thay thế việc phải chờ kết thúc buổi chụp mới rút thẻ nhớ copy và gửi link thủ công.
- Cho phép khách mời, người mẫu hoặc ban tổ chức sự kiện quét **1 mã QR duy nhất** ngay tại chỗ để nhận liên tục các ảnh vừa chụp theo thời gian thực trên trình duyệt, không cần cài đặt ứng dụng.
- Hỗ trợ nối tiếp ảnh liên tục vào cùng phiên QR hiện tại, đồng thời đối chiếu thẻ nhớ để đẩy bù những tấm bị lỡ khi mạng chập chờn.

### Các phần trong hệ thống
Dự án được tổ chức thành 5 thành phần chính:

1. **`mobile/` — ShotDropVN Studio (Android & iOS App)**
   - Xây dựng bằng **React Native / Expo** kết hợp module native **Kotlin (`ShotDropUsbOtg`)** giao tiếp **USB OTG** (Canon EOS PTP / MTP / USB Mass Storage SAF) và máy chủ **Wi-Fi FTP** nội bộ.
   - Nhiệm vụ: kết nối máy ảnh hoặc chọn ảnh trên điện thoại, tự động phát hiện ảnh JPEG mới chụp qua OTG / Wi-Fi FTP, upload ảnh lên lưu trữ đám mây, sinh mã QR chia sẻ, đối chiếu & sync ảnh còn thiếu từ thẻ nhớ, quản lý/tách QR/xoá ảnh, nâng cấp gói Pro tự động qua SePay VietQR và dọn sạch phiên khi kết thúc.

2. **`desktop/` — ShotDropVN Desktop (macOS Tauri 2-Way Sync & FTP Studio)**
   - Xây dựng bằng **Tauri v2 (Rust + React/TypeScript)**.
   - Nhiệm vụ: đồng bộ 2 chiều (Cloud ↔ thư mục Mac cục bộ) cho phép hậu kỳ trực tiếp trên Lightroom/Capture One, tích hợp máy chủ **Canon Wi-Fi FTP** (`0.0.0.0:2121`), bộ lọc khung giờ chụp, hẹn lịch xuất ảnh tự động và nâng cấp gói Pro qua SePay VietQR.

3. **`web/` — Guest Photo Gallery (Web App)**
   - Xây dựng bằng **Next.js (App Router) + Tailwind CSS**.
   - Nhiệm vụ: trang web công khai tại đường dẫn `/s/[hash]` (kèm API đồng bộ `/api/sync`) hiển thị album ảnh live khi khách quét mã QR, lọc ảnh theo khung giờ chụp, xem Lightbox độ phân giải gốc, tải ảnh lẻ hoặc tải trọn bộ `.ZIP`, tự cập nhật khi có ảnh mới từ Mobile/Desktop và xoá trắng dữ liệu hiển thị ngay khi nhiếp ảnh gia kết thúc phiên.

4. **`be/` — Backend, Database Schema & Edge Functions (Supabase)**
   - Sử dụng **Supabase** (PostgreSQL + Storage Bucket `shotdrop_photos` + Supabase Realtime + Edge Function `sepay-webhook`).
   - Nhiệm vụ: lưu thông tin phiên chụp (`public.sessions`), danh sách ảnh (`public.photos`), gói thuê bao & lịch sử giao dịch SePay (`public.user_subscriptions`, `public.payment_transactions`), file ảnh công khai trên Storage và đẩy sự kiện realtime về Mobile, Desktop & Web Gallery.

5. **`scripts/` & `version.json` — Tiện ích phát hành**
   - Chứa script đồng bộ số phiên bản (`scripts/bump-version.js`) giữa root, `mobile/`, Android `build.gradle`, `desktop/` và `web/`.

---

## 2. Phân quyền Đăng nhập & Khác biệt giữa Gói Free / Gói Pro

### 2.1. Yêu cầu Đăng nhập bắt buộc trước khi thao tác
Trên cả **Mobile (`mobile/`)**, **Desktop (`desktop/`)** và **Web Studio (`web/`)**, mọi chức năng tác nghiệp của nhiếp ảnh gia đều **yêu cầu đăng nhập tài khoản** (Google OAuth, Email/Mật khẩu, `@username`, OTP Email hoặc OTP SĐT):
- Chọn ảnh upload từ thư viện hoặc thẻ nhớ máy ảnh.
- Kết nối cáp **USB OTG**, chọn thư mục OTG, bật tự động đẩy ảnh (`AUTO ON`) hoặc bấm **Sync ảnh mới nhất**.
- Bật máy chủ **Canon Wi-Fi FTP** (`Port 2121`), quét hoặc đẩy lại ảnh FTP.
- Chọn thư mục đồng bộ 2 chiều (`Inbox/` & `Outbox/`), bật Outbox Watcher trên Desktop.
- Tạo mã QR, ghép mã Desktop, xoá ảnh hoặc kết thúc phiên chụp.
- *(Lưu ý: Trang khách mời quét mã QR `/s/[hash]` trên trình duyệt Web vẫn mở công khai để khách xem và tải ảnh ngay mà không cần đăng nhập).*

### 2.2. Gói Free vs Gói Pro (100.000đ/tháng — Thanh toán tự động qua SePay VietQR)

| Tính năng | Gói Free (Miễn phí) | Gói Pro (100.000đ / tháng) |
| :--- | :--- | :--- |
| **Đăng nhập & Tạo mã QR chia sẻ ảnh** | Có (Cáp USB OTG, Wi-Fi FTP, Thư viện) | Có (Cáp USB OTG, Wi-Fi FTP, Thư viện, Desktop) |
| **Quản lý & Tính phiên chụp (`Phiên X/20`)** | **Không tính phiên** (Đã xoá hoàn toàn bộ đếm phiên & danh sách chuyển phiên ở bản Free) | **Có tính phiên & quản lý đa phiên** (Mở tới **20 phiên QR song song**, chuyển phiên, tách ảnh đã chọn sang mã QR mới độc lập) |
| **Hẹn giờ tự động kết thúc phiên** | Không (Kết thúc thủ công) | **Có** (Đặt lịch tự động đóng link QR & dọn dữ liệu theo giờ cụ thể) |
| **Giới hạn ảnh & Đồng bộ Desktop 2 chiều** | Tiêu chuẩn | Không giới hạn số lượng ảnh, đồng bộ 2 chiều `Inbox/` ↔ `Outbox/` (Lightroom / Capture One) & tắt Watermark |

---

## 3. Hướng dẫn các bước sử dụng App Mobile & Desktop (ShotDropVN)

### Bước 1: Đăng nhập tài khoản Studio
- Mở app **ShotDropVN** trên điện thoại (iOS / Android) hoặc **ShotDropVN Desktop** trên macOS / Windows.
- Chạm vào nút **Tài khoản / Đăng nhập** ở góc phải trên cùng (hoặc bấm vào bất kỳ nút tính năng nào để hệ thống tự mở màn hình Đăng nhập).
- Đăng nhập nhanh bằng **Google**, **Email / `@username`**, **OTP Email** hoặc **Số điện thoại**.

### Bước 2: Chuẩn bị & kết nối máy ảnh (USB OTG hoặc Wi-Fi FTP)
- **Nếu chụp trực tiếp từ máy ảnh qua cáp USB OTG:**
  1. Cắm cáp Mini-USB/Type-C từ máy ảnh (hoặc đầu đọc thẻ) qua cáp/Hub OTG vào điện thoại.
  2. Bật nguồn máy ảnh, thiết lập lưu ảnh **JPEG** và nhớ **tắt Wi-Fi trên máy ảnh** (nhiều máy ảnh Canon sẽ khoá cổng USB nếu đang bật Wi-Fi).
  3. Khi hộp thoại hệ thống hiện lên, bấm **Cho phép (OK)** để cấp quyền USB cho ứng dụng. Nếu chưa nhận, bấm **Cấp quyền & Kết nối OTG** hoặc **Quét lại OTG** trong khung trạng thái OTG.
  4. Trường hợp dùng đầu đọc thẻ / chế độ Mass Storage, bấm **Chọn thư mục OTG** và cấp quyền truy cập thư mục `DCIM` trên thẻ.
- **Nếu chụp không dây qua Canon Wi-Fi FTP:**
  1. Chuyển sang tab **Wi-Fi** ở cuối màn hình (hoặc khung **Wi-Fi Camera FTP** trên Desktop) và gạt bật máy chủ FTP (`Port 2121`).
  2. Nhập địa chỉ `IP`, `Port 2121`, tài khoản `shotdrop` / mật khẩu `1234` vào mục **FTP Transfer** trên máy ảnh Canon để ảnh chụp xong tự bay thẳng vào phiên QR.

### Bước 3: Bắt đầu upload & tạo mã QR phiên chụp
Bạn có 2 cách để bắt đầu đẩy ảnh sau khi đã đăng nhập:
- **Cách A — Chụp tự động qua máy ảnh USB OTG / Wi-Fi FTP (khuyến nghị khi tác nghiệp):**
  - Đảm bảo công tắc ở góc bảng OTG / Wi-Fi đang ở trạng thái **AUTO ON**.
  - Bấm chụp tấm ảnh đầu tiên trên máy ảnh: app tự lấy file JPEG, tạo **mã QR** (ví dụ `#abc123`) và upload lên đám mây.
  - Từ tấm thứ 2 trở đi, mỗi ảnh mới chụp sẽ tự động upload nối tiếp vào **chính mã QR & đường link đang mở** (khách không cần quét lại mã mới).
- **Cách B — Chọn ảnh thủ công:**
  - Khi chưa có mã QR: bấm **Chọn ảnh từ thư viện điện thoại** (hoặc **Chọn ảnh từ máy ảnh / thư viện** nếu đang cắm OTG) để chọn ảnh đẩy lên và sinh mã QR ngay.
  - Khi đã có mã QR đang mở: bấm **Upload thêm ảnh** để bổ sung ảnh từ thẻ nhớ máy ảnh hoặc thư viện điện thoại vào cùng mã QR hiện tại.

### Bước 4: Dùng nút Sync đối chiếu khi rớt mạng hoặc thiếu ảnh
- Khi mạng chập chờn khiến auto-upload bị trượt tấm mới chụp, hoặc bạn muốn đẩy thêm ảnh từ thẻ nhớ, hãy bấm nút **Sync ảnh mới nhất từ máy ảnh**.
- App sẽ quét danh sách ảnh hiện có trên thẻ nhớ, **đối chiếu (compare)** với danh sách ảnh đã upload và chỉ tải + upload bù những tấm chưa lên QR.

### Bước 5: Cho khách quét QR, quản lý ảnh & tính phiên (Gói Pro)
- Đưa mã QR đang hiển thị trên màn hình cho khách quét trực tiếp, hoặc bấm **Chia sẻ Link** để gửi URL album sang Zalo/Messenger/tin nhắn.
- Chạm vào ảnh trong lưới bên dưới để chọn (hiện thanh nổi **Đã chọn X ảnh** cùng các nút **Chọn tất cả**, **Bỏ chọn**, **Mở**) để xoá ảnh khỏi phiên.
- **Dành riêng cho Gói Pro (`100.000đ/tháng` qua SePay VietQR):**
  - Hiển thị bộ đếm **Phiên (`X/20`)** trên thẻ QR Studio Deck, Sidebar Desktop và Web Studio để tạo mới, theo dõi số phiên đang mở và chuyển đổi qua lại giữa tối đa **20 phiên QR song song**.
  - Trong hộp thoại chọn ảnh, mở khoá tính năng **Tạo mã QR mới & Upload riêng ... ảnh** để tách nhóm ảnh đã chọn sang một album QR độc lập.
  - Mở khoá tính năng **Hẹn giờ tự kết thúc phiên** để tự động đóng link QR và dọn dữ liệu đúng giờ đã hẹn.

### Bước 6: Kết thúc phiên & xoá dữ liệu Web
- Khi buổi chụp kết thúc và muốn đóng link QR, bấm **Kết thúc phiên** (hoặc để hệ thống tự kết thúc theo lịch hẹn trên gói Pro).
- App sẽ xoá toàn bộ phiên, danh sách ảnh và file ảnh trên máy chủ lưu trữ để trang Web không còn load lại dữ liệu của phiên cũ trước khi đưa app về trạng thái sẵn sàng cho buổi chụp mới.
