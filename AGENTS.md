# AGENTS.md

Tài liệu này cung cấp hướng dẫn cho các AI coding agent (Claude Code, Cursor, Copilot, Antigravity, v.v.) khi làm việc với mã nguồn trong repository này.

> **Phạm vi (Scope):** File này cấu hình cho các agent làm việc trên chính repository `tails-engine`. Không dùng để copy sang project khác hoặc đưa vào cấu hình agent toàn cục; tài sản tái sử dụng là các skill trong `skills/`, không phải file này.

## Tổng quan repository

`tails-engine` là repository standalone chứa các AI agent skills tương thích với [`skills.sh`](https://skills.sh). Các skill nằm tại `skills/<name>/SKILL.md` và được cài đặt qua `npx skills add <owner>/tails-engine --skill <name>`. Repository cũng cung cấp bộ tooling Node.js không dùng dependency ngoài để validate, đồng bộ catalog trong `README.md` và chạy A/B evaluation cục bộ.

Tên thư mục worktree local (`coho`) không phải tên repository.

## Lệnh

Yêu cầu Node.js `>= 20.0.0`. Không cài đặt dependency npm nào; toàn bộ script chỉ dùng các built-in module của Node.js.

```bash
npm run validate          # kiểm tra frontmatter SKILL.md, giới hạn dòng, link nội bộ, syntax .mjs, evals/cases/<name>.json
npm run sync              # tạo lại bảng catalog skills trong README.md
npm run sync:check        # báo lỗi nếu catalog trong README bị lỗi thời (CI)
npm test                  # chạy test suite node:test (tests/*.test.mjs)
npm run version:check     # xem version hiện tại trong package.json và tag v* mới nhất
npm run version:audit     # kiểm tra SemVer, tag git, validate, sync:check và npm test
npm run version:bump -- <patch|minor|major|X.Y.Z>  # tăng version trong package.json (không auto-commit)
npm run eval -- --skill <skill-name>                                    # xem các eval case
node scripts/run-evals.mjs --skill <skill-name> --run --runner "<cmd>"  # chạy A/B eval
```

Repository dùng `node:test` tích hợp sẵn của Node.js (không cài dependency ngoài). CI (`.github/workflows/ci.yml`) chạy `npm run validate`, `npm run sync:check`, `npm test` và `npm run version:audit -- --fast` trên Node 20 và 22.

## Hợp đồng skill

Được thực thi bởi `scripts/validate-skills.mjs`:

- `SKILL.md` bắt đầu bằng frontmatter `---` chứa `name` và `description`.
- `name` khớp `^[a-z0-9]+(-[a-z0-9]+)*$`, tối đa 64 ký tự và trùng với tên thư mục cha.
- `description` tối đa 1024 ký tự, tối thiểu 20 ký tự, nêu rõ cả skill làm gì lẫn dùng khi nào (thiếu dấu hiệu trigger như `"Use when"` sẽ sinh cảnh báo).
- `SKILL.md` cảnh báo khi vượt 250 dòng và báo lỗi khi vượt 500 dòng; chuyển phần chi tiết sang `references/`.
- `evals/cases/<name>.json` là tùy chọn, nhưng khi có mặt phải có cấu trúc `{ "cases": [...] }` với các field `id` và `prompt` không rỗng và duy nhất. Mỗi case phải định nghĩa `verifyScript` hoặc mảng `checks` không rỗng.
- Các field để AI/LLM tự chấm (`rubric`, `llmJudge`, `llm_judge`, `judgePrompt`, `graderPrompt`, v.v.) bị từ chối.

## Kiến trúc

`scripts/lib/skills.mjs` là lớp dùng chung duy nhất: parser frontmatter dạng YAML-like tối giản (hỗ trợ block scalar `|`/`>`, bỏ qua nested map), hàm `resolveInside` chặn path/symlink traversal, và `discoverSkills`. Cả 3 CLI đều dùng lớp này — không lặp lại logic parse.

- `scripts/validate-skills.mjs` — thực thi hợp đồng skill; tách biệt warning và error; exit 1 nếu có bất kỳ error nào.
- `scripts/sync-catalog.mjs` — chỉ ghi lại vùng giữa `<!-- SKILLS_TABLE:START -->` và `<!-- SKILLS_TABLE:END -->` trong `README.md`; `--check` chỉ so sánh, không ghi file.
- `scripts/run-evals.mjs` — chế độ inspect liệt kê các case. Chế độ A/B (`--run --runner`) chạy mỗi case 2 lần: `baseline` trong thư mục tạm rỗng, `treatment` trong thư mục tạm có copy `SKILL.md` và `references/` vào `.agents/skills/<name>/`. Cả hai gọi runner bên ngoài qua `spawnSync` với `shell: false`. Sau đó chạy `verifyScript` của case (`node <script> --workspace <dir> --case <id>`, kỳ vọng JSON `{passed,total,details}`) cùng các built-in check (`fileExists`, `fileNonEmpty`, `fileContains`, `fileMatches`). Kết quả verdict gồm `improved`, `regressed`, `neutral`, hoặc `both-fail`; exit 1 khi có regression hoặc lỗi hạ tầng.

Verifier tự viết phải in `{"passed":n,"total":n,"details":[...]}` ra stdout và exit khác 0 khi fail.

## Bất biến quan trọng

- Không bao giờ tin output hay lời tự báo cáo thành công của AI trong eval. Chỉ các kiểm tra deterministic mới được chấm điểm artifact.
- Chỉ `SKILL.md` và `references/` của skill được mount vào treatment workspace; thư mục `evals/` ở root repository (cũng như các thư mục khác ngoài skill) thì không.
- Đường dẫn tương đối trong các check được resolve theo eval workspace, không phải thư mục repository. Các script dùng `resolveInside` để chặn path traversal và symlink escape.
- Chạy `npm run sync` sau khi thêm hoặc đổi tên skill để catalog trong `README.md` luôn đồng bộ.

## Thêm skill mới

Tạo `skills/<kebab-case-name>/SKILL.md` với frontmatter hợp lệ, giữ file dưới giới hạn dòng bằng cách chuyển chi tiết vào `references/`, tùy chọn thêm `evals/cases/<kebab-case-name>.json` với kiểm tra deterministic, rồi chạy `npm run validate` và `npm run sync`.
