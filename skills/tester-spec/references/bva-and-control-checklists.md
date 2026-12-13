# Checklist BVA & Kiểm Thử Theo Loại UI Control

Sử dụng tài liệu này khi thiết kế chi tiết cột `Big item`, `Medium item` và `Test Object` cho từng thành phần giao diện. Chỉ áp dụng các mục tương ứng với rule có trong spec (kết hợp [writing-rules.md](writing-rules.md)).

---

## 1. Bảng Phân Nhóm Control & Quy Tắc Nhanh

| Loại Control | Thành phần tiêu biểu | Nhánh cần kiểm tra tối thiểu |
| :--- | :--- | :--- |
| **Simple Input** | Textbox, Textarea, Password | `Valid` (`< max`, `= max`, hợp lệ, trim space), `Invalid` (blank, space-only, `> max`, sai format, `<HTML>`/`<Script>`, emoji), `Event` (placeholder, tooltip `(i)`, ẩn/hiện password) |
| **Number / Currency** | Số lượng, Đơn giá, % | `Valid` (`min`, `max`, giá trị thập phân hợp lệ), `Invalid` (số âm, `0` nếu không cho phép, `< min`, `> max`, nhập chữ/ký tự đặc biệt, tràn số) |
| **Date / Time Picker** | Ngày sinh, Từ ngày–Đến ngày | `Valid` (hôm nay, trong khoảng hợp lệ, năm nhuận `29/02`), `Invalid` (quá khứ/tương lai nếu bị chặn, `Start Date > End Date`, nhập tay sai format `DD/MM/YYYY`) |
| **Single / Multi Select** | Dropdown, Radio, Checkbox, Toggle | `Check Data` (đủ option, không cắt chữ, giá trị mặc định), `Check searchbar` (với dropdown có tìm kiếm), chọn từng option / chọn nhiều / bỏ chọn tất cả |
| **File Upload** | Avatar, Đính kèm chứng từ, Import CSV/Excel | `Valid` (đúng định dạng, `= max size`), `Invalid` (sai định dạng `.exe`/`.sh`, `> max size`, file rỗng `0 KB`, tên file dài/ký tự đặc biệt/tiếng Việt có dấu) |
| **Gridview & Pagination** | Bảng dữ liệu, Thanh phân trang | Đúng/đủ cột & dữ liệu từ DB, thứ tự sort mặc định, empty state (0 bản ghi), chuyển trang (`<<`, `<`, `>`, `>>`), đổi page size |
| **Action Button & Popup** | Lưu, Hủy, Xóa, Xuất file, Modal | Trạng thái `enabled`/`disabled`, `Multi click` nút submit (tránh tạo trùng), xác nhận/hủy popup, giữ hay mất dữ liệu khi đóng modal |

---

## 2. Chi Tiết BVA Theo Control Phổ Biến

### 2.1. Textbox / Textarea
- **Biên độ dài:** `min - 1` (nếu có min), `= min`, `min < len < max`, `= max`, `max + 1` (gõ tay và `copy/paste`).
- **Khoảng trắng:** Để trống, chỉ nhập `space`, `space` ở đầu/cuối chuỗi (kiểm tra auto-trim).
- **Ký tự & An toàn:** Tiếng Việt có dấu, ký tự đặc biệt cho phép/không cho phép, emoji, chuỗi `<script>alert(1)</script>`, `<b>HTML</b>`, SQLi payload cơ bản (`' OR 1=1 --`).

### 2.2. Date Picker (Từ ngày – Đến ngày)
- Biên thời gian: Ngày nhỏ nhất cho phép (`minDate`), `minDate - 1`, ngày lớn nhất (`maxDate`), `maxDate + 1`.
- Logic cặp ngày: `Start Date = End Date`, `Start Date < End Date`, `Start Date > End Date`.
- Ngày đặc biệt: `29/02` năm nhuận vs năm thường, cuối tháng `30`/`31`, chuyển giao năm `31/12` -> `01/01`.

### 2.3. File Upload
- Kích thước: `1 byte`, `= maxSize`, `maxSize + 1 byte`, `0 byte` (file rỗng).
- Định dạng: Đúng đuôi mở rộng nhưng đổi nội dung/magic bytes (nếu spec yêu cầu kiểm tra), sai đuôi mở rộng.
- Hủy chọn file trong hộp thoại OS (đảm bảo không mất file đã chọn trước đó nếu spec quy định).
