# tails-engine

Đây là dự án `tails-engine` — repository standalone chứa các AI agent skills tương thích với [`skills.sh`](https://skills.sh), kèm tooling Node.js `>= 20.0.0` không phụ thuộc dependency npm bên ngoài.

> **Phạm vi (Scope):** File này cấu hình cho các agent làm việc trên chính repository `tails-engine`, không phải các project khác. Không copy file này sang project khác hay vào cấu hình agent toàn cục; tài sản tái sử dụng là các skill trong `skills/`.

*(Lưu ý: tên thư mục worktree local như `coho` không phải tên repository.)*

## Quy ước

- Mỗi skill nằm tại `skills/<name>/SKILL.md` và được cài đặt qua `npx skills add <owner>/tails-engine --skill <name>`.
- `scripts/lib/skills.mjs` là lớp dùng chung duy nhất cho việc parse frontmatter (`|`/`>`, bỏ qua nested map), `discoverSkills` và `resolveInside` — không lặp lại logic này ở các script khác.

## Pull Requests

- Mọi PR nhắm vào `main` phải pass cả `npm run validate` và `npm run sync:check`.
- Ưu tiên các PR nhỏ, tập trung vào một skill hoặc một thay đổi cụ thể thay vì sửa diện rộng nhiều file dùng chung cùng lúc.
- Nếu PR có thêm, xóa, đổi tên skill hoặc đổi `description`, hãy chạy `npm run sync` và đính kèm phần cập nhật `README.md` trong PR.

## Ranh giới

- **Không chỉnh sửa** `SKILL.md`, `references/`, `scripts/`, `templates/` khi eval đang chạy.
- **Luôn làm:** Chạy `npm run validate` và `npm run sync:check` sau khi thêm, sửa hoặc đổi tên skill.
- **Luôn làm:** Dùng `resolveInside` để chặn path/symlink traversal khi xử lý đường dẫn trong eval workspace, và gọi runner qua `spawnSync` với `shell: false`.
- **Luôn làm:** Chỉ dùng kiểm tra deterministic để chấm artifact trong eval.
- **Không bao giờ:** Tin vào output hay lời tự báo cáo của AI trong eval, hoặc thêm các field tự chấm (`rubric`, `llmJudge`, `judgePrompt`, ...).
- **Không bao giờ:** Cài thêm dependency npm bên ngoài hay nhân bản logic parse frontmatter ngoài `scripts/lib/skills.mjs`.
- **Không bao giờ:** Sửa tay nội dung giữa `<!-- SKILLS_TABLE:START -->` và `<!-- SKILLS_TABLE:END -->` trong `README.md` — luôn dùng `npm run sync`.
