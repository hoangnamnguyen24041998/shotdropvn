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

## 2. Hướng dẫn các bước sử dụng App Mobile (ShotDrop VN)

### Bước 1: Chuẩn bị & kết nối thiết bị
- Mở app **ShotDrop VN** trên điện thoại Android.
- **Nếu chụp trực tiếp từ máy ảnh qua USB OTG:**
  1. Cắm cáp Mini-USB/USB từ máy ảnh (hoặc đầu đọc thẻ) qua cáp/Hub Type-C OTG vào điện thoại.
  2. Bật nguồn máy ảnh, thiết lập lưu ảnh **JPEG** và nhớ **tắt Wi-Fi trên máy ảnh** (nhiều máy ảnh Canon sẽ khoá cổng USB nếu đang bật Wi-Fi).
  3. Khi hộp thoại Android hiện lên, bấm **Cho phép (OK)** để cấp quyền USB cho ứng dụng. Nếu chưa nhận, bấm **Cấp quyền & Kết nối OTG** hoặc **Quét lại OTG** trong khung trạng thái OTG.
  4. Trường hợp dùng đầu đọc thẻ / chế độ Mass Storage, bấm **Chọn thư mục OTG** và cấp quyền truy cập thư mục `DCIM` trên thẻ.

### Bước 2: Bắt đầu upload & tạo mã QR phiên chụp
Bạn có 2 cách để bắt đầu đẩy ảnh:
- **Cách A — Chụp qua máy ảnh USB OTG (khuyến nghị khi tác nghiệp):**
  - Đảm bảo công tắc ở góc bảng OTG đang ở trạng thái **AUTO ON**.
  - Bấm chụp tấm ảnh đầu tiên trên máy ảnh: app tự lấy file JPEG, tạo **1 mã QR mới** (ví dụ `#abc123`) và upload lên web.
  - Từ tấm thứ 2 trở đi, mỗi ảnh mới chụp sẽ tự động upload nối tiếp vào **chính mã QR & đường link đang mở** (khách không cần quét lại mã mới).
- **Cách B — Chọn ảnh thủ công:**
  - Khi chưa có phiên QR: bấm **Chọn ảnh từ thư viện điện thoại** (hoặc **Chọn ảnh từ máy ảnh / thư viện** nếu đang cắm OTG) để chọn ảnh đẩy lên và sinh mã QR ngay.
  - Khi đã có phiên QR đang mở: bấm **Upload thêm ảnh** để bổ sung ảnh từ thẻ nhớ máy ảnh hoặc chuyển sang **Thư viện điện thoại** chọn ảnh đẩy vào cùng QR hiện tại.

### Bước 3: Dùng nút Sync đối chiếu khi rớt mạng hoặc thiếu ảnh
- Khi mạng chập chờn khiến auto-upload bị trượt tấm mới chụp, hoặc bạn muốn đẩy thêm ảnh cũ từ thẻ nhớ, hãy bấm nút **Sync ảnh mới nhất từ máy ảnh**.
- App sẽ quét danh sách ảnh hiện có trên thẻ nhớ, **đối chiếu (compare)** với danh sách ảnh đã upload ở phiên hiện tại và chỉ tải + upload bù những tấm chưa lên QR.

### Bước 4: Cho khách quét QR hoặc gửi link
- Đưa mã QR đang hiển thị trên màn hình cho khách quét trực tiếp, hoặc bấm **Chia sẻ Link** để gửi URL album sang Zalo/Messenger/tin nhắn.

### Bước 5: Quản lý danh sách ảnh đã upload
- Chạm vào ảnh trong lưới bên dưới để chọn (hiện thanh nổi **Đã chọn X ảnh** cùng các nút **Chọn tất cả**, **Bỏ chọn**, **Mở**), hoặc nhấn giữ 1 ảnh để thao tác nhanh.
- Bấm **Mở** trên thanh chọn để xem danh sách ảnh đã chọn và thực hiện:
  - **Tạo mã QR mới & Upload riêng ... ảnh**: tách nhóm ảnh đã chọn sang một album QR độc lập.
  - **Xoá ... ảnh đã chọn khỏi danh sách**: gỡ ảnh khỏi danh sách mobile, Supabase và Web.

### Bước 6: Kết thúc phiên & xoá dữ liệu Web
- Khi buổi chụp kết thúc và muốn đóng link QR, bấm **Kết thúc phiên**.
- App sẽ xoá toàn bộ phiên, danh sách ảnh và file ảnh trên máy chủ lưu trữ để trang Web không còn load lại dữ liệu của phiên cũ trước khi đưa app về trạng thái sẵn sàng cho buổi chụp mới.
