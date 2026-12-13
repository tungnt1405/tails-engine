# tails-engine

Đây là dự án `tails-engine` — repository standalone chứa các AI agent skills tương thích với [`skills.sh`](https://skills.sh), kèm tooling Node.js `>= 20.0.0` không phụ thuộc dependency npm bên ngoài.

> **Phạm vi (Scope):** File này cấu hình cho các agent làm việc trên chính repository `tails-engine`, không phải các project khác. Không copy file này sang project khác hay vào cấu hình agent toàn cục; tài sản tái sử dụng là các skill trong `skills/`.

*(Lưu ý: tên thư mục worktree local như `coho` không phải tên repository.)*

## Cấu trúc dự án

```text
skills/       → Thư mục chứa từng skill (skills/<name>/SKILL.md và references/)
evals/        → Bộ đánh giá skill ở root (cases/, fixtures/, README.md, skill-impact.md)
scripts/      → CLI Node.js zero-dependency (validate-skills.mjs, sync-catalog.mjs, run-evals.mjs) và lib/skills.mjs
.github/      → Cấu hình GitHub Actions CI (.github/workflows/ci.yml)
README.md     → Tài liệu tổng quan và bảng catalog skill tự động đồng bộ
package.json  → Định nghĩa các lệnh npm (validate, sync, sync:check, eval), không dùng dependency ngoài
```

## Quy ước

- Mỗi skill nằm tại `skills/<name>/SKILL.md` và được cài đặt qua `npx skills add <owner>/tails-engine --skill <name>`.
- `SKILL.md` bắt đầu bằng frontmatter `---` có `name` và `description`:
  - `name` khớp `^[a-z0-9]+(-[a-z0-9]+)*$`, tối đa 64 ký tự và trùng tên thư mục cha.
  - `description` dài từ 20 đến 1024 ký tự, nêu rõ skill làm gì và dùng khi nào (thiếu dấu hiệu trigger như `"Use when"` sẽ sinh cảnh báo).
- Giới hạn ngữ cảnh: `SKILL.md` cảnh báo khi vượt 250 dòng và fail khi vượt 500 dòng — tách nội dung chi tiết sang `skills/<name>/references/` (progressive disclosure).
- `evals/cases/<name>.json` (trong `evals/`) là tùy chọn; nếu có phải theo dạng `{ "cases": [...] }` với `id` và `prompt` không rỗng, duy nhất, và mỗi case phải có `verifyScript` hoặc mảng `checks` không rỗng.
- Các field để AI tự chấm (`rubric`, `llmJudge`, `llm_judge`, `judgePrompt`, `graderPrompt`, v.v.) bị từ chối. Chỉ chấm điểm bằng kiểm tra deterministic.
- `scripts/lib/skills.mjs` là lớp dùng chung duy nhất cho việc parse frontmatter (`|`/`>`, bỏ qua nested map), `discoverSkills` và `resolveInside` — không lặp lại logic này ở các script khác.

## Đóng góp

- Khi thêm hoặc chỉnh sửa skill:
  1. Tạo `skills/<kebab-case-name>/SKILL.md` với frontmatter hợp lệ và giữ độ dài trong ngưỡng cho phép.
  2. Tách phần hướng dẫn/tài liệu bổ sung sang `skills/<name>/references/`.
  3. Tùy chọn thêm eval case tại `evals/cases/<name>.json` với `verifyScript` (in JSON `{"passed":n,"total":n,"details":[...]}` ra stdout và exit khác 0 khi fail) hoặc built-in `checks`.
  4. Chạy `npm run validate` và `npm run sync` để kiểm tra hợp đồng skill và cập nhật `README.md`.
- Khi sửa tooling trong `scripts/`, giữ nguyên nguyên tắc zero-dependency (chỉ dùng built-in module của Node.js `>= 20.0.0`).

## Lệnh

```bash
npm run validate          # kiểm tra frontmatter, giới hạn dòng và schema evals/cases
npm run sync              # tạo lại bảng catalog skills trong README.md
npm run sync:check        # kiểm tra README.md có đồng bộ không (dùng trong CI)
npm run eval -- --skill <skill-name>                                    # xem danh sách eval case
node scripts/run-evals.mjs --skill <skill-name> --run --runner "<cmd>"  # chạy A/B eval
```

Không có test framework riêng. CI (`.github/workflows/ci.yml`) chạy `npm run validate` và `npm run sync:check` trên mỗi PR vào `main`.

## Evals (A/B)

- Mục tiêu: tổng treatment đạt **> 90%** và cao hơn baseline (mỗi case có thể `improved`/`neutral`, nhưng tổng thể phải chứng minh skill hiệu quả hơn). Nếu chưa đạt, chỉ sửa skill **giữa các lần chạy**; tối đa 10 lần, lần thứ 11 dừng và báo cáo.
- **Không chỉnh sửa** `SKILL.md`, `references/`, `scripts/`, `templates/` khi eval đang chạy.
- Ghi kết quả và workspace giữ lại vào `/tmp/tails-eval-<skill>/`; không commit artifact eval.

## Pull Requests

- Mọi PR nhắm vào `main` phải pass cả `npm run validate` và `npm run sync:check`.
- Ưu tiên các PR nhỏ, tập trung vào một skill hoặc một thay đổi cụ thể thay vì sửa diện rộng nhiều file dùng chung cùng lúc.
- Nếu PR có thêm, xóa, đổi tên skill hoặc đổi `description`, hãy chạy `npm run sync` và đính kèm phần cập nhật `README.md` trong PR.

## Ranh giới

- **Luôn làm:** Chạy `npm run validate` và `npm run sync:check` sau khi thêm, sửa hoặc đổi tên skill.
- **Luôn làm:** Dùng `resolveInside` để chặn path/symlink traversal khi xử lý đường dẫn trong eval workspace, và gọi runner qua `spawnSync` với `shell: false`.
- **Luôn làm:** Chỉ dùng kiểm tra deterministic để chấm artifact trong eval.
- **Không bao giờ:** Tin vào output hay lời tự báo cáo của AI trong eval, hoặc thêm các field tự chấm (`rubric`, `llmJudge`, `judgePrompt`, ...).
- **Không bao giờ:** Cài thêm dependency npm bên ngoài hay nhân bản logic parse frontmatter ngoài `scripts/lib/skills.mjs`.
- **Không bao giờ:** Sửa tay nội dung giữa `<!-- SKILLS_TABLE:START -->` và `<!-- SKILLS_TABLE:END -->` trong `README.md` — luôn dùng `npm run sync`.
