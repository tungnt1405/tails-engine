# Checklist Chuẩn Bị Test Data & Môi Trường

Sử dụng checklist này trước khi điền cột `Pre-condition`, `Test data` hoặc khởi tạo Postman Environment để đảm bảo test case có thể thực thi ngay.

> **Tài liệu liên quan:** [SKILL.md](../SKILL.md) · [writing-rules.md](writing-rules.md) · [testcase-sheet-standard.md](testcase-sheet-standard.md) · [api-testcase-standard.md](api-testcase-standard.md)

---

## 1. Environment & URLs
- Xác định môi trường chạy (`Dev` / `Staging` / `UAT`), `base_url` cho UI/API.
- Danh sách trình duyệt / thiết bị cần test (`Chrome`, `Firefox`, `Safari (PC)`, `Safari (iOS)`, `Chrome (Android)`).

## 2. Test Accounts (Phân Quyền)
- Tài khoản hợp lệ theo từng Role (Admin, Staff, Customer, Viewer).
- Tài khoản trạng thái đặc biệt: bị khóa (`Locked`), chưa kích hoạt (`Inactive`), hết hạn token (`Expired`).

## 3. Dữ Liệu Nền (Pre-condition Data)
- Bản ghi tồn tại sẵn trong DB để phục vụ các luồng **Xem chi tiết / Tìm kiếm / Sửa / Xóa / Trùng mã**.
- Bản ghi ở trạng thái biên nghiệp vụ (vd: đơn hàng đã hoàn thành/đã hủy không được phép sửa/hủy lại).
- Dữ liệu trống (`Empty state`) cho màn hình danh sách/tìm kiếm không có kết quả.

## 4. Dữ Liệu Biên & Dữ Liệu Lỗi (Boundary & Negative Data)
- Chuỗi chuẩn theo độ dài: `< min`, `= min`, `= max`, `> max` (đếm chính xác số ký tự).
- Payload an toàn: `<script>alert(1)</script>`, `<b>test</b>`, emoji, chuỗi chỉ có dấu cách `"   "`, chuỗi có khoảng trắng đầu/cuối `"  abc  "`.
- File mẫu upload (nếu có): file hợp lệ `<= maxSize`, file vượt `maxSize`, file sai định dạng, file `0 KB`.
