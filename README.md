# Thời khóa biểu

Website xem thời khóa biểu. Dữ liệu lưu SQLite, nhập từ file Excel.

## Chạy

```bash
npm install
npm run seed
npm start
```

Mở http://localhost:3000

## File Excel

Sheet đầu tiên cần các cột (thứ tự không bắt buộc):

| Cột | Ý nghĩa |
| --- | --- |
| Họ và Tên | Học sinh / người học |
| Lớp | Lớp |
| Thứ | Thứ 2 … Thứ 7 |
| Buổi | Sáng / Chiều |
| Tiết | Số tiết |
| Môn Học | Môn |
| Phòng Học | Phòng |
| giáo viên | Giáo viên |
| Loại tiết | Lý thuyết, thực hành… |
| Ghi chú | Ghi chú |

Nhấn **Nhập Excel** trên website để thay toàn bộ dữ liệu trong SQLite.
