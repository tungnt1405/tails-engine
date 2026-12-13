# Đặc Thù Kiểm Thử Theo Loại Dự Án & Bug Hotspots

Chọn nhóm kiểm thử bổ sung phù hợp với ngữ cảnh dự án bên cạnh bộ test case chuẩn:

> **Tài liệu liên quan:** [SKILL.md](../SKILL.md) · [testcase-sheet-standard.md](testcase-sheet-standard.md) · [writing-rules.md](writing-rules.md)

---

## 1. New Build (Xây Dựng Mới)

- **Trọng tâm:** Phủ đủ **3 trục** (`Vòng đời màn hình`, `Nhánh theo control`, `Biên dữ liệu & An toàn`).
- **Hotspots thường gặp:**
  - Trạng thái khởi tạo (`Check Initial`) sai mặc định hoặc nút `Submit` không `disabled` khi chưa đủ điều kiện.
  - Quên kiểm tra đồng bộ dữ liệu sang màn hình liên quan (`Check màn hình ảnh hưởng`).
  - `Multi click` nút Lưu/Tạo gây tạo trùng bản ghi.

---

## 2. Enhancement / Maintain (Nâng Cấp / Bảo Trì)

- **Trọng tâm:** Ngoài test case cho phần mới/sửa đổi, **bắt buộc** có nhóm **Regression & Backward Compatibility**.
- **Checklist bổ sung:**
  - Dữ liệu cũ (tạo trước khi nâng cấp, có thể thiếu field mới hoặc `NULL`) vẫn hiển thị, sửa, xóa bình thường.
  - Các luồng/màn hình dùng chung API hoặc bảng DB không bị ảnh hưởng ngoài ý muốn.
  - Phân quyền cũ vẫn hoạt động đúng; feature flag bật/tắt không làm lỗi giao diện.

---

## 3. Migration (Chuyển Đổi Dữ Liệu / Hệ Thống)

- **Trọng tâm:** Đối soát tính toàn vẹn dữ liệu giữa hệ thống nguồn (Source) và đích (Target) trước, trong và sau khi migrate.
- **Các nhóm test case bắt buộc:**
  1. **Pre-Migration & Count/Checksum:** Tổng số bản ghi nguồn = đích; đối soát tổng tiền/số lượng/checksum.
  2. **Mapping & Transform:** Kiểu dữ liệu, `NULL`/default value, tách/gộp cột, enum/status mapping.
  3. **8 nhóm Negative bắt buộc:** Thiếu/NULL khóa bắt buộc, sai format, trùng lặp (Duplicate), lỗi encoding (`Shift-JIS` -> `UTF-8`, tiếng Việt có dấu), vượt quá độ dài cột đích (Oversized), gián đoạn giữa chừng (Interrupted/Retry), ký tự đặc biệt/Injection, đứt gãy khóa ngoại (Referential Integrity).
  4. **Functional & Rollback:** Chức năng trên hệ thống mới chạy trơn tru với dữ liệu đã migrate; quy trình Rollback khôi phục đúng trạng thái ban đầu khi có sự cố.
