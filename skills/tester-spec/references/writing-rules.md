# Quy Tắc Viết Test Case & Chống Suy Diễn (Writing Rules)

Tài liệu này quy định các nguyên tắc viết nội dung test case chính xác, nhất quán và bám sát tài liệu đặc tả (SRS / BA Spec / API Spec / Figma).

> **Tài liệu liên quan:** [SKILL.md](../SKILL.md) · [testcase-sheet-standard.md](testcase-sheet-standard.md) · [api-testcase-standard.md](api-testcase-standard.md) · [test-data-checklist.md](test-data-checklist.md)

---

## 1. Nguyên Tắc Document-First (Không Suy Diễn / No Hallucination)

Test case chỉ được mô tả hành vi, quy tắc và thông báo lỗi đã được định nghĩa rõ trong tài liệu đặc tả.

| Tình huống trong Spec | ❌ Sai (Tự suy diễn) | ✅ Đúng (Theo Spec) |
| :--- | :--- | :--- |
| Spec ghi "Tối đa 16 ký tự" nhưng không có nội dung lỗi | `Expected: Hiển thị lỗi "Không được vượt quá 16 ký tự"` | `Expected: Hiển thị thông báo lỗi vượt quá độ dài` + ghi `Q&A` ở cột `Note` |
| Spec **không** nhắc trường là bắt buộc | Tự thêm case bỏ trống -> báo lỗi bắt buộc | Không tự bịa rule; nếu nghi ngờ thiếu spec thì ghi `[Needs SRS confirmation]` ở cột `Note` |
| Spec nêu mã lỗi `ER#03` nhưng không ghi câu chữ | `Expected: ER#03: Mật khẩu không khớp` | `Expected: Hiển thị thông báo lỗi ER#03` |
| Spec không đề cập rule bảo mật/session cụ thể | Tự bịa rule timeout 15 phút | Chỉ test bảo mật cơ bản (`<HTML>`, `<Script>`, auth 401/403); không tự bịa thông số chưa có trong spec |

---

## 2. Giữ Nguyên Tên Gốc Từ Spec

- **Tên màn hình, tên trường, tên nút, tên tab, tên cột:** Viết chính xác theo ngôn ngữ/từ khóa trong spec hoặc UI design (không tự ý dịch ngược hoặc đổi tên).
- **Giá trị option** (Radio, Dropdown, Status): Viết đúng nguyên văn giá trị trong spec.
- **Mã lỗi & Message:** Copy nguyên văn `[MSG-...]` / `errorCode` nếu spec có cung cấp.

---

## 3. Quy Ước Viết Từng Cột

- **`Pre-condition`:** Ghi rõ điều kiện tiên quyết theo từng gạch đầu dòng (role đăng nhập, trạng thái bản ghi, dữ liệu nền DB).
- **`Steps`:** Đánh số thứ tự rõ ràng (`1.`, `2.`, `3.`).
  - Với màn hình **Chỉnh sửa (Edit)**: Bước 1 luôn là xóa dữ liệu cũ của trường đang kiểm tra trước khi nhập dữ liệu mới.
- **`Expected Result (*)`:** Đánh số tương ứng với bước tạo ra kết quả. Nêu rõ:
  - Kết quả xử lý (lưu DB, chuyển màn, đóng popup, HTTP status code).
  - Thông báo (mã message, nội dung nếu có, vị trí inline/toast, màu sắc).
  - Side-effect (đồng bộ sang màn hình liên quan, cập nhật trạng thái).
- **`Note`:** Dùng để gắn link bug, lý do `Pending`/`Reject`, hoặc danh sách điểm cần hỏi BA/Dev (`[Q&A]` / `[Needs SRS confirmation]`).
