# ManagerTask

Ứng dụng quản lý nhóm và dự án bằng Express, EJS và MySQL. Dự án có thể tạo thủ công hoặc bằng Gemini AI, sau đó chỉnh sửa cùng một biểu mẫu.

## Chạy ứng dụng

1. Cài Node.js và MySQL. Với cơ sở dữ liệu mới, chạy `dataMT.sql` để tạo các bảng nền.
2. Cấu hình `.env` với `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` (ví dụ `ManagerTask`), `SESSION_SECRET` và tùy chọn `PORT`. Đặt `GEMINI_API_KEY` nếu dùng AI.
3. Chạy `npm install` rồi `npm start`. Mở http://localhost:5000 hoặc cổng đã cấu hình.

Ứng dụng tự chạy migration khi khởi động. Tài khoản MySQL cần quyền tạo và sửa bảng. Migration chuyển mỗi giai đoạn cũ thành một công việc tương ứng, giữ trạng thái và người phụ trách. Giai đoạn cũ đang thực hiện được quy đổi thành 50% tiến độ. Nên sao lưu cơ sở dữ liệu trước khi nâng cấp.

## Sử dụng

- Tạo nhóm để trở thành trưởng nhóm. Thêm tài khoản bằng tên đăng nhập hoặc email, xóa thành viên hoặc chuyển quyền cho thành viên. Một tài khoản có thể thuộc nhiều nhóm.
- Tài khoản cũ có thể lưu email trong mục Email tài khoản. Email được lưu trực tiếp, chưa có bước xác minh qua email.
- Tạo dự án thủ công hoặc bằng AI. Trong trang chỉnh sửa, trưởng nhóm có thể sửa tên, mô tả, ngày dự án, thêm hoặc xóa giai đoạn và công việc, đặt deadline, ưu tiên và phân công lại.
- Thành viên xem dự án của nhóm và cập nhật trạng thái, phần trăm tiến độ, link sản phẩm của công việc được giao. Trưởng nhóm có thể cập nhật mọi công việc trong dự án nhóm.
- Tiến độ dự án và từng thành viên là trung bình phần trăm của các công việc tương ứng. Task ở trạng thái Review và Completed có tiến độ 100%.
- Xóa thành viên sẽ bỏ phân công các công việc của họ trong nhóm. Dự án cá nhân chỉ hiển thị cho chủ sở hữu.
- Báo cáo PDF có thể tải khi dự án hoàn thành.

## Kiểm thử

Chạy `npm test` để kiểm tra biểu mẫu và phân quyền bằng dữ liệu giả lập.

Sau khi khởi động ứng dụng ít nhất một lần, chạy `node scripts/smoke-db.js` để kiểm tra nhóm, chuyển quyền, dự án và công việc trên MySQL. Dữ liệu thử được rollback khi kết thúc.
