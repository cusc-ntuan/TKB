# Thời khóa biểu THPT Chuyên Lý Tự Trọng, Cần Thơ

<p align="center">
  <img src="https://img.shields.io/badge/Status-Live-success" alt="Live" />
  <img src="https://img.shields.io/badge/Node.js-18%2B-339933" alt="Node.js 18+" />
  <img src="https://img.shields.io/badge/Express.js-5-000000?logo=express&logoColor=white" alt="Express.js" />
  <img src="https://img.shields.io/badge/Database-Turso-0A7A5C" alt="Turso" />
</p>

Web app tra cứu thời khóa biểu theo lớp, giáo viên và học sinh, với giao diện sạch, nhanh và dễ dùng.

- Live: https://xemtkb.io.vn
- Repo: https://github.com/cusc-ntuan/TKB_LTT

## Features

- Tìm lịch học theo lớp, giáo viên hoặc học sinh
- Xem theo tuần hoặc theo ngày
- Chia sẻ bộ lọc qua URL
- Xuất lịch học buổi chiều còn lại trong tuần sang iOS Calendar, nhắc trước 30 phút
- In / sao chép lịch hiện tại
- Trang quản trị `/import` để nhập dữ liệu từ Excel, CSV hoặc JSON
- Trang `/manage` chỉ đọc dành cho quản trị viên để xem thống kê và chi tiết thời khóa biểu của học sinh được thêm thủ công
- Trang `/parents` cho phụ huynh đăng ký/đăng nhập, quản lý hồ sơ và xem thống kê tiết đã học
- Phụ huynh có thể xác nhận từng tiết đã học trên trang chủ; thống kê theo tháng, môn và giáo viên đếm số tiết, chưa quy đổi thành tiền
- Phụ huynh đã đăng nhập thêm và chỉnh sửa thời khóa biểu học thêm tại `/schedule-edit`
- Hỗ trợ thêm nhanh một lịch học lặp lại cho nhiều ngày trong tuần
- Hiển thị thời khóa biểu tách riêng theo từng học sinh trong `/parents`
- Khi phụ huynh đăng nhập, trang chủ kết hợp TKB chính với lịch và tên học sinh riêng của tài khoản đó
- Hỗ trợ analytics và gửi góp ý qua GitHub Issue

## Stack

- Node.js + Express.js
- Turso Database
- Static frontend + server-side API
- PWA-ready web app

## Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

Required env vars:

```env
TURSO_DATABASE_URL=libsql://your-database.turso.io
TURSO_AUTH_TOKEN=your-auth-token
ADMIN_USERNAME=admin
ADMIN_PASSWORD=your-strong-password
ADMIN_SESSION_SECRET=<output-of-openssl-rand-hex-32>
```

`ADMIN_SESSION_SECRET` must contain at least 32 bytes. Generate a unique value with `openssl rand -hex 32`; admin and parent-account sessions are disabled when it is missing or too short.

## Project structure

```bash
public/   # frontend
src/      # server + routes + logic
data/     # sample/import data
test/     # automated tests
```

## Notes

This project is designed for internal school timetable management and public lookup in a simple, efficient workflow.

Thời khóa biểu nhập thủ công và các tiết đã xác nhận được lưu riêng với dữ liệu nhập file. Phụ huynh có thể tự đăng ký tại `/parents` để tạo và quản lý hồ sơ riêng; sau khi đăng nhập, phụ huynh chọn học sinh ở bộ lọc thời khóa biểu trên trang chủ rồi xác nhận từng tiết đã học. Ngày xác nhận được xác định theo thứ trong tuần hiện tại. Báo cáo `/parents` thống kê số tiết đã học theo tháng, môn và giáo viên; mỗi tiết được tính riêng và hệ thống chưa tính tiền do chưa có đơn giá. Phụ huynh cập nhật thời khóa biểu tại `/schedule-edit` (có liên kết từ trang chủ). Trang `/manage` dành cho quản trị viên chỉ cung cấp thống kê và chi tiết hồ sơ học sinh được thêm thủ công, bao gồm cả hồ sơ do phụ huynh tạo. Hồ sơ phụ huynh chỉ xuất hiện trong giao diện phụ huynh theo đúng tài khoản sở hữu hoặc trong khu vực quản trị và không xuất hiện trong tra cứu công khai.

Buổi chiều có 5 tiết, với tiết 1 từ 12:50 đến 13:35. Buổi tối được gộp thành một mục, không chia theo tiết; mỗi lịch tối có khung giờ riêng hiển thị trên trang chủ.
