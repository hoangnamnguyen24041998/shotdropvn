# Changelog

Ghi chú các thay đổi phát hành của **ShotDropVN** (Mobile, Desktop & Web).

---

## v1.2.30 (Build 33) — 2026-11-19

### Giao diện & Trải nghiệm Mobile
- **Sắp xếp lại bố cục màn hình chính:** Đưa section **Ảnh đã upload** & lưới ảnh lên ngay dưới **Mã QR Studio**, và đẩy section kết nối **OTG / Wi-Fi** cùng nút **Hướng dẫn** xuống cuối trang ([App.tsx](mobile/App.tsx)).
- **Khoá nút khi đang xử lý:** Tự động vô hiệu hoá toàn bộ các nút thao tác khác (`Tài khoản`, chuyển/tạo/kết thúc phiên, chia sẻ link, chọn/xoá ảnh, chuyển tab `OTG`/`Wi-Fi`, `AUTO ON`, `Làm mới IP`, `Sync ảnh mới`, `Hướng dẫn`, các nút trong popup chọn ảnh & chuyển phiên) trong lúc đang upload, xoá ảnh, đồng bộ máy ảnh hoặc đăng xuất.
- **Thư viện chọn & crop ảnh mới:** Thay `expo-image-picker` bằng `react-native-media-picker-kit` để chọn nhiều ảnh và crop ảnh đại diện.
- **Tối ưu điều hướng màn Tài khoản:** Đổi nút quay lại sang icon mũi tên (`BackArrowIcon`) và tách toàn bộ handler của `UserMenuModal` sang custom hook `useUserMenuController`.

### Tài khoản, Hồ sơ & Xác thực (Mobile & Desktop)
- **Tự đóng trình duyệt sau khi đăng nhập / đăng ký Google (Mobile):** Tích hợp `expo-web-browser` (`ASWebAuthenticationSession` trên iOS và Chrome Custom Tabs `createTask: false` trên Android) để trình duyệt tự đóng ngay khi redirect về `vn.shotdrop.mobile://auth-callback`, tránh lặp trao đổi mã OAuth.
- **Đăng xuất 1 chạm mượt mà, có Loading Center:** Hiển thị spinner loading ở giữa màn hình (`Đang đăng xuất...`) trên cả Mobile và Desktop, sửa triệt để lỗi tự khôi phục phiên cũ khiến UI bị giật và phải bấm 2 lần.
- **Chỉnh sửa ảnh đại diện (Avatar) trên Mobile:** Cho phép chọn, crop tròn (`512x512`) và tải ảnh đại diện lên trong mục **Sửa hồ sơ**, hiển thị đồng bộ ở cả Header và màn hình Tài khoản.
- **Gọn màn hình khách:** Gỡ nút Đăng nhập Google khỏi thẻ tổng quan khi chưa đăng nhập trên Mobile (vẫn có đầy đủ trong màn Đăng nhập / Đăng ký).
- **Cập nhật UI gói Free / Pro & Phiên chụp:** Tự reset quyền gói và xoá danh sách phiên cục bộ khi đăng xuất, ẩn thẻ gói khi chưa đăng nhập và thống nhất bộ đếm số phiên đang mở.

### Cập nhật ứng dụng & Hạ tầng Build
- **In-App Store Update + OTA:** Hỗ trợ kiểm tra cập nhật qua Store (`@nameisjayant/react-native-in-app-update`) song song với OTA (`expo-updates` runtime `1.2.30`).
- **Tự động vá phụ thuộc khi cài package:** Cập nhật `scripts/patch-media-picker.js` để tự vá tương thích React Native 0.88 Android (`getCurrentActivity()`) và Swift 6 (`expo-modules-jsi`) khi build iOS trên Xcode 26+.

---

## v1.2.29 (Build 32)
- Tích hợp `@nameisjayant/react-native-in-app-update` song song với cơ chế cập nhật OTA qua `expo-updates`.
- Đồng bộ header channel OTA và cải thiện thông báo lỗi từ `expo-updates`.

## v1.2.28 (Build 31)
- Nâng cấp `runtimeVersion` lên `1.2.28` và chuyển OAuth Desktop sang deep-link callback `vn.shotdrop.desktop://`.
