# AGENTS.md

Tài liệu này cung cấp hướng dẫn cho các AI coding agent (Claude Code, Cursor, Copilot, Antigravity, v.v.) khi làm việc với mã nguồn trong repository này.

> **Phạm vi (Scope):** File này cấu hình cho các agent làm việc trên chính repository `tails-engine`. Không dùng để copy sang project khác hoặc đưa vào cấu hình agent toàn cục; tài sản tái sử dụng là các skill trong `skills/`, không phải file này.

## Bất biến quan trọng

- Không cài đặt dependency npm bên ngoài; chỉ dùng các built-in module của Node.js `>= 20.0.0`.
- Không bao giờ tin output hay lời tự báo cáo thành công của AI trong eval. Chỉ các kiểm tra deterministic mới được chấm điểm artifact.
- Chỉ `SKILL.md` và `references/` của skill được mount vào treatment workspace; thư mục `evals/` ở root repository (cũng như các thư mục khác ngoài skill) thì không.
- Đường dẫn tương đối trong các check được resolve theo eval workspace, không phải thư mục repository. Các script dùng `resolveInside` để chặn path traversal và symlink escape.
- Chạy `npm run sync` sau khi thêm hoặc đổi tên skill để catalog trong `README.md` luôn đồng bộ.
- Khi thêm hoặc sửa skill, xem `.claude/skills/contributing-skill/SKILL.md`.
