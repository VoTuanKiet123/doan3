# KỊCH BẢN DEMO & KIỂM THỬ TOÀN DIỆN — BADMINTONHUB

> Tài liệu hướng dẫn trình bày trực tiếp toàn bộ chức năng hệ thống **BadmintonHub** theo luồng dữ liệu liên hoàn (**Khách vãng lai → Khách hàng → Nhân viên POS → Quản trị viên**), đối chiếu 100% với mã nguồn thực tế (`frontend/src/App.jsx`, `backend/server.js`, `backend/seed.js`).

---

## 1. CHUẨN BỊ TRƯỚC KHI DEMO (PRE-DEMO CHECKLIST)

### 1.1. Lệnh khởi chạy hệ thống (mở 2 cửa sổ Terminal)

1. **Nạp lại dữ liệu demo sạch cho ngày hôm nay** *(chỉ chạy khi muốn reset dữ liệu sân/booking/ca/báo cáo về trạng thái mẫu chuẩn; không xóa tài khoản hiện có)*:
   ```powershell
   cd c:\Users\Lenovo\doan3\backend
   node seed.js
   ```
2. **Terminal 1 — Khởi chạy Backend (cổng `5000`)**:
   ```powershell
   cd c:\Users\Lenovo\doan3\backend
   npm run dev
   ```
   - Xác nhận log báo `✅ MongoDB Connected successfully` và truy cập `http://localhost:5000/` trả về `{"message":"🏸 Badminton Court API is running!"}`.
3. **Terminal 2 — Khởi chạy Frontend (cổng `5173`)**:
   ```powershell
   cd c:\Users\Lenovo\doan3\frontend
   npm run dev
   ```
   - Mở trình duyệt Google Chrome tại: **`http://localhost:5173`**.

> **Mẹo trình bày:** Đảm bảo đang ở trạng thái **chưa đăng nhập** trước khi bắt đầu Phần 1. Nếu đang đăng nhập sẵn, bấm **Đăng xuất** (hệ thống sẽ xóa sạch token/state và hard reload về đầu trang `/`).

### 1.2. Bảng tài khoản demo (từ `backend/seed.js` & `backend/seedPOS.js`)

| Vai trò | Họ tên hiển thị | Email đăng nhập | Mật khẩu | SĐT | Ghi chú dữ liệu mẫu |
| --- | --- | --- | --- | --- | --- |
| **Khách hàng (`user`)** | Nguyễn Huỳnh Văn Thuận | `nguyenhuynhvanthuan1012@gmail.com` | `123456` | `0794729278` | Có sẵn **Ví BadmintonHub: 200.000đ**, lịch sử đặt sân, đánh giá 5 sao & lịch sử giao dịch ví |
| **Nhân viên quầy (`pos_staff`)** | Nhân Viên Quầy | `posstaff@badminton.com` | `123456` | `0901000002` | Có sẵn ca làm việc đang mở hôm nay (quỹ định mức `500.000đ`) |
| **Nhân viên ca 2 (`pos_staff`)** | Lễ Tân Ca 2 *(tùy chọn)* | `posstaff2@badminton.com` | `123456` | — | Tạo bằng `node seedPOS.js` (dùng khi muốn demo mở ca mới / nhận bàn giao ca) |
| **Quản trị viên (`admin`)** | Quản Trị Viên | `admin@badminton.com` | `123456` | `0901000001` | Toàn quyền truy cập phân hệ `/admin` |

*(Lưu ý: `seed.js` chỉ tạo tài khoản với mật khẩu `123456` nếu tài khoản chưa có trong MongoDB; nếu trước đó bạn đã đổi mật khẩu tài khoản cá nhân trên Atlas, hãy dùng mật khẩu bạn đã đặt.)*

---

## 2. KỊCH BẢN DEMO LIÊN HOÀN THEO TỪNG VAI TRÒ (END-TO-END FLOW)

### PHẦN 1: KHÁCH VÃNG LAI (GUEST) — Thời lượng ~2 phút

| Bước | Đường dẫn (URL) & Thao tác cụ thể | Kết quả mong đợi & Điểm nhấn chỉ cho giảng viên |
| --- | --- | --- |
| **1.1** | Mở **`/`** (Trang chủ). Cuộn từ trên xuống dưới xem Banner carousel, 3 thẻ phân hạng sân **Sân A / Sân B / Sân C**, danh sách 6 sân cầu lông, mục giải đấu nổi bật, khối CTA **"Đăng ký tài khoản miễn phí"** và Footer. | - Giao diện hiện đại, hiển thị **ảnh thật của 6 sân** (không phải khung chữ A/B/C tĩnh).<br>- Badge phân hạng sân đồng bộ màu pastel (A: vàng, B: xanh lá, C: xanh dương).<br>- Banner CTA `"Đăng ký tài khoản miễn phí"` và link `"Đăng ký miễn phí"` ở Footer hiển thị đầy đủ khi chưa đăng nhập. |
| **1.2** | Bấm **"Danh sách sân"** trên Navbar → **`/courts`**. Thử nhập từ khóa lọc (ví dụ `"VIP"`) hoặc bấm lọc hạng **A / B / C**. | - Hiển thị đủ `6/6` sân cầu lông với khung ảnh ngang cân đối, không cắt mép.<br>- Lọc tức thì theo tên và hạng sân. |
| **1.3** | Bấm **"Lịch trống"** → **`/schedule`**. Chọn ngày hôm nay hoặc ngày mai. | - **Điểm nhấn:** Hiển thị **Lưới lịch trống theo ngày (Schedule Matrix)** cho toàn bộ 6 sân theo từng khung giờ, phân biệt màu trực quan: trống, đã đặt, bảo trì/tạm ngưng. |
| **1.4** | Bấm **"Giải đấu"** → **`/events`**, sau đó bấm vào 1 giải đấu đang mở đăng ký → **`/events/:id`**. | - Poster giải đấu hiển thị trọn vẹn tỉ lệ chuẩn không bị cắt chữ.<br>- Xem đầy đủ thời gian, địa điểm, hạn đăng ký, số suất còn lại, nhà tài trợ. |
| **1.5** | Bấm **"Theo dõi sửa vợt"** → **`/racket-service`**. Nhập thử mã phiếu mẫu (ví dụ `SV-YYMMDD-001`) + SĐT khách `0794729278` và bấm tra cứu. | - Khách vãng lai không cần đăng nhập vẫn tra cứu được tiến độ phiếu căng vợt công khai; **ẩn ghi chú nội bộ** của nhân viên. |
| **1.6** | **Kiểm tra phân quyền (`ProtectedRoute`)**: Gõ trực tiếp lên thanh địa chỉ **`/my-bookings`**, **`/admin`**, **`/pos`**. | - Hệ thống tự động chặn và chuyển hướng về **`/login`**, chứng minh bảo vệ tuyến đường ở Frontend (và API trả `401/403` ở Backend). |

---

### PHẦN 2: KHÁCH HÀNG (USER) — Thời lượng ~4 phút

| Bước | Đường dẫn (URL) & Thao tác cụ thể | Kết quả mong đợi & Điểm nhấn chỉ cho giảng viên |
| --- | --- | --- |
| **2.1** | Mở **`/login`**. Nhập thử sai mật khẩu (ví dụ `wrong123`) → bấm **Đăng nhập**. Sau đó đăng nhập đúng bằng `nguyenhuynhvanthuan1012@gmail.com` / `123456`. | - Sai mật khẩu báo lỗi rõ ràng (`401`).<br>- Đăng nhập thành công tự chuyển về `/`; thử gõ lại `/login` hoặc `/register` bị `GuestRoute` chặn đẩy về `/`.<br>- Khối CTA `"Đăng ký tài khoản miễn phí"` ở cuối trang chủ và link `"Đăng ký miễn phí"` ở Footer **tự động ẩn đi**. |
| **2.2** | Bấm vào tên tài khoản trên Navbar → **`/profile`**. | - Hiển thị hồ sơ cá nhân, hạng thành viên (**Đồng / Bạc / Vàng**), **Ví BadmintonHub (`200.000đ`)** và lịch sử biến động ví (`walletTransactions`). |
| **2.3** | Vào **`/courts`** → chọn **Sân B1** (hoặc **Sân C1**) → bấm **"Đặt sân"** → **`/book/:courtId`**. Chọn **ngày hôm nay**, chọn 1 khung giờ trống (ví dụ `19:00 – 20:00` hoặc khung giờ kế tiếp còn trống) → bật tùy chọn **"Sử dụng số dư Ví BadmintonHub"** *(nếu đủ 100% tiền sân)* → bấm **Xác nhận đặt sân**. | - **Điểm nhấn 1 (Đặt sân + Ví):** Đơn đặt sân tạo thành công, sinh mã vé dạng **`BHUB-XXXXXX`**, chuyển thẳng sang **Đã xác nhận / Đã thanh toán**, trừ đúng số dư ví.<br>- *(Ghi lại mã `BHUB-XXXXXX` vừa tạo để mang sang Phần 3 cho Nhân viên POS Check-in!)* |
| **2.4** | Quay lại **`/book/:courtId`**, chọn thêm 1 khung giờ trống khác (ví dụ ngày mai `08:00 – 09:00`), chọn thanh toán **Chuyển khoản VietQR** (không dùng ví) → bấm **Đặt sân**. | - **Điểm nhấn 2 (VietQR + SePay):** Hiển thị mã **VietQR MB Bank** kèm số tiền chính xác, nội dung chuyển khoản định danh `BHUB-XXXXXX` và đồng hồ đếm ngược giữ chỗ 15 phút. *(Chỉ cho giảng viên thấy hệ thống tự đối soát qua SePay Webhook và gửi vé QR check-in qua Gmail).* |
| **2.5** | Chuyển sang tab **"📅 Đặt cố định theo tháng"** ngay trên **`/book/:courtId`**, chọn thứ trong tuần và khoảng 2–3 tuần tới → bấm **Kiểm tra lịch trống (Preview)**. | - **Điểm nhấn 3 (Đặt cố định tháng):** Hệ thống tự động quét và liệt kê danh sách các buổi trống / buổi xung đột trước khi xác nhận đặt theo lô (`batchId`). |
| **2.6** | Mở **`/my-bookings`**. Kiểm tra đơn vừa đặt ở Bước 2.3 (đã xác nhận, có mã QR Check-in) và đơn ở Bước 2.4 (chờ thanh toán). Bấm **Hủy lịch** trên đơn chờ thanh toán (hoặc 1 đơn >24h) để minh họa chính sách hủy. | - Hiển thị đầy đủ mã vé, trạng thái, nút xem mã QR Check-in.<br>- Hủy đơn theo đúng chính sách hoàn tiền (nếu đã thanh toán >24h sẽ hoàn trực tiếp vào Ví BadmintonHub). |
| **2.7** | *(Tùy chọn)* Vào **`/events`** → mở 1 giải đấu → bấm **"Đăng ký tham gia"** → kiểm tra tại **`/my-registrations`**. | - Đăng ký thành công với cơ chế chống tranh chấp suất cuối (CAS guard), xuất hiện trong danh sách giải đã đăng ký. |
| **2.8** | **Kiểm tra phân quyền RBAC & luồng Đăng xuất**: Thử gõ **`/admin`** hoặc **`/pos`** → bị từ chối. Sau đó về **`/`**, cuộn xuống giữa trang rồi bấm **Đăng xuất** trên menu tài khoản. | - Tài khoản `user` không vào được `/admin` hay `/pos`.<br>- Bấm **Đăng xuất**: hệ thống xóa sạch `localStorage`/`sessionStorage`, **tải lại toàn bộ trang (hard reload) và đưa về đầu trang `/`** ở trạng thái khách vãng lai sạch. |

---

### PHẦN 3: NHÂN VIÊN QUẦY (POS STAFF) — Thời lượng ~4 phút

| Bước | Đường dẫn (URL) & Thao tác cụ thể | Kết quả mong đợi & Điểm nhấn chỉ cho giảng viên |
| --- | --- | --- |
| **3.1** | Mở **`/login`**, đăng nhập bằng `posstaff@badminton.com` / `123456`. Hệ thống điều hướng vào **`/pos`** (`POSDashboard`). | - Hiển thị 4 thẻ chỉ số: **Tổng số sân (`6`)**, **Đặt sân hôm nay**, **Đang mở phiên**, **Doanh thu ca** (định dạng chuẩn VNĐ, ví dụ `640.000đ`, không bị `NaNđ`).<br>- Sơ đồ 6 sân trực quan với 5 trạng thái màu sắc. |
| **3.2** | Vào **`/pos/shift`** (`POSShift`). Xem ca đang mở hiện tại và lịch sử ca trước. | - **Điểm nhấn (Imprest System):** Hiển thị **Quỹ định mức (`500.000đ`)**, **Doanh thu tiền mặt**, **Chuyển khoản**, **Dự kiến tồn** và nút **Đóng ca** (có đối soát chênh lệch và xác nhận bàn giao ca hai chiều). |
| **3.3** | Vào **`/pos/checkin`** (`POSCheckIn`). Trang tự động tải danh sách booking của ngày hôm nay. Tìm đúng mã vé **`BHUB-XXXXXX`** khách vừa đặt ở **Bước 2.3** → bấm **Check-in**. | - Trang tự tải lịch hôm nay ngay khi mở (không bắt nhập 2 ký tự).<br>- Trạng thái booking chuyển **`confirmed` → `checked_in`**, sân tương ứng trên sơ đồ chuyển màu vàng (**Đang mở phiên**). |
| **3.4** | Ngay trên phiên đang chơi ở **`/pos/checkin`**, bấm **Thêm dịch vụ**: thêm `1 Nước suối` và `1 Thuê vợt cầu lông Yonex` (có tiền cọc). Sau đó bấm **Check-out**, chọn trả vợt tình trạng **Tốt** (hoàn cọc), chọn phương thức **💵 Tiền mặt** (hoặc **🏦 Chuyển khoản** — lưu ý nút VNPay QR đã được ẩn sạch) → **Xác nhận Check-out**. | - **Điểm nhấn (Liên kết phiên + Cọc thiết bị):** Tính đúng tiền dịch vụ + tự hoàn cọc khi trả vợt tốt, tự trừ/cộng tồn kho, chuyển phiên sang **`checked_out`** và cập nhật ngay vào doanh thu ca. |
| **3.5** | *(Tùy chọn)* Vào **`/pos/walkin`** (`POSWalkIn`) hoặc **`/pos/orders`** (`POSOrders`). Tạo nhanh 1 đơn bán nước cho khách lẻ tại quầy (`1 Revive chanh muối`). | - Sinh đơn dịch vụ `SO-YYYYMMDD-XXXX`, trừ tồn kho thời gian thực, hỗ trợ in hóa đơn K80. |
| **3.6** | Vào **`/pos/racket-service`** (`RacketServiceDesk`). Bấm **Tạo phiếu mới**: nhập tên khách `"Nguyễn Huỳnh Văn Thuận"`, SĐT `0794729278`, vợt `"Yonex Astrox 77"`, loại dịch vụ `"Căng dây"`, dây `"BG65"`, lực căng `26 lbs`, tiền công `50.000đ`, tiền dây `120.000đ` → **Lưu**, sau đó cập nhật trạng thái `Đã nhận → Đang làm`. | - Sinh mã phiếu tự động `SV-YYMMDD-XXX` (không trùng mã nhờ cơ chế tự đồng bộ Counter), lưu lịch sử trạng thái để khách tra cứu công khai tại `/racket-service`. |
| **3.7** | Vào **`/pos/checklist`** (`POSCourtCheck`) và **`/pos/maintenance`** (`POSMaintenance`). Giới thiệu quy trình nhân viên gửi kiểm tra sân theo checklist mẫu và ghi nhật ký bảo trì / nghiệm thu lại (Maintenance v2). | - Thể hiện rõ phân tách trách nhiệm hai vai trò giữa Nhân viên trực sân và Admin. |
| **3.8** | Bấm **Đăng xuất** ở cuối Sidebar POS. | - Hard reload sạch về đầu trang chủ `/`. |

---

### PHẦN 4: QUẢN TRỊ VIÊN (ADMIN) — Thời lượng ~4 phút

| Bước | Đường dẫn (URL) & Thao tác cụ thể | Kết quả mong đợi & Điểm nhấn chỉ cho giảng viên |
| --- | --- | --- |
| **4.1** | Mở **`/login`**, đăng nhập bằng `admin@badminton.com` / `123456` → tự động vào **`/admin`** (`AdminDashboard`). | - Xem 6 thẻ KPI tổng quan (**Tổng sân, Tổng booking, Người dùng, Doanh thu hôm nay, Doanh thu tháng, Bảo trì đang xử lý**) và danh sách booking gần đây đã cập nhật đơn từ Phần 2–3. |
| **4.2** | Vào **`/admin/bookings`** (`AdminBookings`). Tìm mã **`BHUB-XXXXXX`** của Phần 2–3. | - Thấy trọn vòng đời đơn đặt sân: khách đặt → POS check-in → thêm dịch vụ → check-out hoàn tất. |
| **4.3** | Vào **`/admin/courts`** (`AdminCourts`). Bấm **Sửa** trên 1 sân để giới thiệu tính năng chỉnh sửa thông tin & upload ảnh từ máy tính hoặc dán URL (không cần bấm xóa sân mẫu). | - Hiển thị đủ 6 sân kèm ảnh thật, giá/giờ và trạng thái hoạt động. |
| **4.4** | Vào **`/admin/maintenance`** (`AdminMaintenance`), **`/admin/maintenance/calendar`** (`MaintenanceCalendar`) và **`/admin/inspections`** (`AdminInspections`). | - **Điểm nhấn (Maintenance v2):** Xem danh sách phiếu bảo trì (`BT-YYMMDD-XXX`), lịch bảo trì trực quan, hàng đợi báo cáo kiểm tra từ POS, luồng phê duyệt & nghiệm thu 6 trạng thái kèm tổng hợp chi phí và `downtimeMinutes`. |
| **4.5** | Vào **`/admin/rentals`** (`AdminRentals`). Bấm nút **"Hôm nay"** để lọc các đơn thuê vợt/giày trong ngày. | - Hiển thị ngay các đơn thuê thiết bị của ngày hôm nay (kể cả đơn thuê vợt vừa phát sinh ở Phần 3), kèm 4 thẻ KPI: Đang cho thuê, Tiền cọc đang giữ, Đã hoàn cọc, Phí hư hỏng/mất. |
| **4.6** | Vào **`/admin/products`** (`AdminProducts`) & **`/admin/pricing`** (`AdminPricing`) & **`/admin/cancellation-policy`** (`AdminCancellationPolicy`). | - Kiểm tra tồn kho đã tự động trừ sau đơn POS ở Phần 3; giới thiệu bảng giá động theo giờ thường / giờ vàng / cuối tuần và cấu hình chính sách hoàn tiền hủy sân. |
| **4.7** | Vào **`/admin/events`** (`AdminEvents`), **`/admin/users`** (`AdminUsers`), **`/admin/analytics`** (`AdminAnalytics`), **`/admin/settings`** (`AdminSettings`). | - Quản lý giải đấu & danh sách người đăng ký (có thể thấy lượt đăng ký từ Bước 2.7).<br>- **Thống kê (`/admin/analytics`)**: Biểu đồ doanh thu theo ngày/tháng, tỷ lệ lấp đầy sân (đã trừ giờ đóng sân bảo trì), doanh thu thuần.<br>- **Cấu hình (`/admin/settings`)**: Quỹ tiền lẻ định mức (`500.000đ`), thông tin cơ sở & giờ mở/đóng cửa. |
| **4.8** | Bấm **Đăng xuất** ở Sidebar Admin để kết thúc phần demo. | - Hard reload sạch về đầu trang chủ `/`. |

---

## 3. KIỂM TRA TÍNH SẴN SÀNG CỦA DỮ LIỆU (`backend/seed.js`)

Toàn bộ `backend/seed.js` đã được rà soát và đồng bộ sẵn sàng cho buổi demo 4 vai trò:

1. **Dữ liệu thuê thiết bị (`serviceorders`)**: Đã đồng bộ chính xác với schema `ServiceOrder.js` (`productCategory`, `depositPerItem`, `rentalStatus: "in_use" / "returned_good"`, `rentalReturnedAt`, `rentalDamageFee`) để trang `/admin/rentals` hiển thị chuẩn KPI và badge trạng thái từng món ngay khi bấm **"Hôm nay"**.
2. **Số dư Ví BadmintonHub (`200.000đ`)**: Khách mẫu `nguyenhuynhvanthuan1012@gmail.com` có sẵn `200.000đ` (kèm `balanceAfter` khớp từng giao dịch ví), đủ thanh toán 100% bằng ví ở cả khung giờ thường lẫn giờ vàng (Sân A/B/C).
3. **An toàn sinh mã phiếu (`BT-...` / `SV-...`)**: Cơ chế tự đồng bộ `Counter` bằng `$max` đã có sẵn trong `Maintenance.js` và `RacketServiceTicket.js`, đảm bảo sau khi chạy `node seed.js`, việc tạo mới phiếu bảo trì hoặc phiếu căng vợt trong lúc demo không bao giờ bị trùng mã.
