---
name: contributing-skill
description: Dùng khi thêm, sửa hoặc đổi tên skill, hoặc sửa tooling trong repo tails-engine — quy trình tạo SKILL.md, tách references, thêm eval case và chạy validate/sync.
---

## Đóng góp

- Khi thêm hoặc chỉnh sửa skill:
  1. Tạo `skills/<kebab-case-name>/SKILL.md` với frontmatter hợp lệ và giữ độ dài trong ngưỡng cho phép.
  2. Tách phần hướng dẫn/tài liệu bổ sung sang `skills/<name>/references/`.
  3. Tùy chọn thêm eval case tại `evals/cases/<name>.json` với `verifyScript` (in JSON `{"passed":n,"total":n,"details":[...]}` ra stdout và exit khác 0 khi fail) hoặc built-in `checks`.
  4. Chạy `npm run validate` và `npm run sync` để kiểm tra hợp đồng skill và cập nhật `README.md`.
- Khi sửa tooling trong `scripts/`, giữ nguyên nguyên tắc zero-dependency (chỉ dùng built-in module của Node.js `>= 20.0.0`).
