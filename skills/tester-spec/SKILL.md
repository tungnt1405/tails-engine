---
name: tester-spec
description: Use when cần thiết kế QA test case từ SRS, BA spec, Figma hoặc API contract, và xuất file test case hoặc Postman Collection/Environment
---

# Tạo Test Case (Generating Test Cases)

## Tổng quan

Thiết kế bộ QA test case bám sát tài liệu đặc tả (**Document-First**) theo **3 trục** (`Vòng đời màn hình`, `Nhánh theo control`, `Biên dữ liệu & An toàn`) và xuất file bằng Node.js không cần `npm install` (`.csv`, `.xlsx`, `.xls`, Postman `.json`).

## Thư mục skill

`SKILL_DIR` là thư mục chứa chính file `SKILL.md` này. Mọi đường dẫn `references/`, `scripts/`, `templates/` bên dưới đều tính từ `SKILL_DIR`. Khi chạy script, dùng đường dẫn tuyệt đối hoặc `"$SKILL_DIR/scripts/<file>.mjs"` — không giả định `scripts/` nằm trong thư mục làm việc hiện tại.

## Tài liệu tham chiếu

| Trường hợp sử dụng | Tài liệu cần đọc |
| :--- | :--- |
| **Mọi trường hợp (Bắt buộc)** | [references/writing-rules.md](references/writing-rules.md) (Document-First, `[Needs SRS confirmation]`)<br>[references/test-data-checklist.md](references/test-data-checklist.md) (Account, DB nền, Test Data) |
| **Test Case UI / Màn hình (19 cột)** | [references/testcase-sheet-standard.md](references/testcase-sheet-standard.md) · [references/bva-and-control-checklists.md](references/bva-and-control-checklists.md)<br>Mẫu: [templates/sample-testcase-input.json](templates/sample-testcase-input.json) |
| **New Build / Enhancement / Migration** | [references/project-types-and-hotspots.md](references/project-types-and-hotspots.md) |
| **Test Case API (17 cột) & Postman** | [references/api-testcase-standard.md](references/api-testcase-standard.md)<br>Mẫu: [templates/sample-api-testcase-input.json](templates/sample-api-testcase-input.json), [templates/sample-postman-input.json](templates/sample-postman-input.json) |

## Khi nào KHÔNG sử dụng

- **Không sử dụng** để viết unit test hoặc integration test bằng code (hãy dùng quy trình TDD / test framework của dự án).

## Quy trình: Test Case UI / Màn hình

1. **Phân tích đầu vào:** Đọc spec/Figma, xác định loại dự án (`New Build` / `Enhancement` / `Migration`), danh sách màn hình, control UI, quy tắc validate, và ghi điểm thiếu vào `note` (`[Needs SRS confirmation]` / `Q&A`).
2. **Thiết kế theo 3 trục & BVA control:**
   - **Vòng đời màn hình:** `GUI` → `Flow` → `Check Initial` → từng control UI → `Check màn hình ảnh hưởng` → `Other cases` (`Keyboard`, `Multi click`, `Network`).
   - **Nhánh theo control:** Tách `Event`, `Valid`, `Invalid` theo [references/bva-and-control-checklists.md](references/bva-and-control-checklists.md).
   - **Biên dữ liệu & An toàn:** `< min`, `= min`, `= max`, `> max`, blank, `space-only`, `space` đầu/cuối, `copy/paste`, trùng dữ liệu, `<HTML>` / `<Script>` / emoji.
3. **Tạo JSON & xuất file:** Dùng cấu trúc theo `"$SKILL_DIR/templates/sample-testcase-input.json"`, nhưng chỉ điền metadata có trong đặc tả/yêu cầu. Bỏ qua `executedDate`/`createDate` ở root để script tự điền ngày hiện tại `YYYY/MM/DD`; bỏ qua `testLevel`/`testEnvironment` của file mẫu nếu đặc tả không nêu — để trống, report sẽ dùng tiêu đề `Test Report`. Không tự đặt mặc định `System Test`/`Integration Test`. **Luôn xuất bằng script**, không tự viết tay CSV/XLSX:
   ```bash
   node "$SKILL_DIR/scripts/generateTestCaseFile.mjs" -f ./cases.json -t csv -o ./out.csv
   ```
   Truyền `-t <csv|xlsx|xls>` theo yêu cầu người dùng (kèm `-r` nếu cần `Record of change` & `Test Report`, hoặc bật `defaultWithReport: true` trong [config.json](config.json); dùng `--no-report` để tắt khi cần). Nếu không truyền `-t`, script lấy theo đuôi file `-o`, biến môi trường `TESTER_SPEC_DEFAULT_FORMAT`, hoặc cấu hình `defaultExportFormat` trong [config.json](config.json) (mặc định `csv`).
4. **Kiểm tra đầu ra:** Đảm bảo lệnh thoát mã `0` và xóa file JSON tạm nếu chỉ tạo để xuất file.

## Quy trình: Test Case API (Bắt buộc kèm Postman)

> **Quy tắc bắt buộc:** Khi test API, **PHẢI** tạo đồng thời **Sheet Test Case API** (`sheetType: "api"`) VÀ **Postman Collection + Environment** ánh xạ 1-1 `reqId`.

1. **Phân tích API Contract:** Method, URL, Auth/Session/CSRF, Headers, Params/Body schema, Validation/Business rules, mã lỗi (`400`, `401`, `403`, `404`, `405`, `422`, `500`).
2. **Phủ đủ 7 nhóm tối thiểu:** `FUNC-SUCCESS` (`N`), `METHOD` (`A`), `AUTH` (`A`), `HEADER` (`A`), `VALID` (`A`/`B`), `NOTFOUND`/`BIZ` (`A`), `SEC` & `SERVER` (`A`).
3. **Xuất Sheet API, Postman & đối soát `ReqID`:** Collection PHẢI có ít nhất 2 folder theo chuẩn `00. Auth/Setup`, `01..N. <Resource> REST API`, `Security Tests` (không gom mọi request vào một folder duy nhất).
   ```bash
   node "$SKILL_DIR/scripts/generateTestCaseFile.mjs" -f ./api-cases.json -t csv -o ./api-testcases.csv
   node "$SKILL_DIR/scripts/generatePostmanFiles.mjs" -f ./postman-spec.json -d ./postman
   node "$SKILL_DIR/scripts/verifyApiPostmanSync.mjs" -s ./api-cases.json -p ./postman-spec.json
   ```
   Truyền `-t <csv|xlsx|xls>` theo yêu cầu người dùng (thêm `-r` nếu cần xuất kèm report, hoặc bật `defaultWithReport: true` trong [config.json](config.json)). Khi không truyền `-t`, script tự lấy theo đuôi `-o`, `TESTER_SPEC_DEFAULT_FORMAT`, hoặc [config.json](config.json). Nếu người dùng chỉ định tên file output, truyền đúng `-o` cho sheet và `--collection-out` / `--env-out` cho Postman.
   - **An toàn credential:** Không bao giờ yêu cầu người dùng cung cấp mật khẩu/token thật hoặc ghi credential vào `postman-spec.json` / `.postman_environment.json`. Mọi biến `type: "secret"` (như `access_token`, `api_key`, password đăng nhập) luôn để `"value": ""` (rỗng) để người dùng tự điền trong Postman sau khi import.

## Quy trình: Đọc & Cập nhật Spec / Collection / Environment đã tạo

Khi cần sửa, thêm hoặc xóa một phần trong file JSON đã có (Test Case Spec JSON, Postman Spec JSON, `.postman_collection.json`, `.postman_environment.json`):

1. **Đọc cấu trúc & lấy vị trí chính xác** (không cần đọc cả file lớn vào context):
   ```bash
   node "$SKILL_DIR/scripts/inspectJsonSpec.mjs" -f ./target.json
   ```
   Có thể lọc theo `--sheet`, `--folder`, `--section`, `--req-id`, `--key`, `--index`, hoặc thêm `--full` để lấy chi tiết item tại vị trí đó.
2. **Kiểm tra & cập nhật theo vị trí** (agent chỉ cần tạo phần nội dung cần thêm/sửa hoặc patch JSON):
   ```bash
   node "$SKILL_DIR/scripts/updateJsonSpec.mjs" -f ./target.json --op update --req-id FUNC-SUCCESS-01 --data '{"expectedStatus":200}'
   node "$SKILL_DIR/scripts/updateJsonSpec.mjs" -f ./target.json -p ./patch.json
   ```
   Script tự động kiểm tra hợp lệ trước và sau khi cập nhật (hỗ trợ `--dry-run` để xem trước, `--op add|update|delete`). Nếu sửa Spec JSON, chạy lại `generateTestCaseFile.mjs` hoặc `generatePostmanFiles.mjs` để đồng bộ file xuất.

## Scripts (`--help` để xem đủ cờ lệnh)

- **Xuất Sheet UI/API (`csv` mặc định, `xlsx`, `xls`):** `node "$SKILL_DIR/scripts/generateTestCaseFile.mjs" -f ./cases.json -o ./out.csv` (xem cờ `-t`, `-r`, `-j` qua `--help`).
- **Xuất Postman Collection & Environment:** `node "$SKILL_DIR/scripts/generatePostmanFiles.mjs" -f ./postman-spec.json -d ./postman` (xem `--collection-out`, `--env-out` qua `--help`).
- **Kiểm tra đồng bộ `ReqID` API ↔ Postman:** `node "$SKILL_DIR/scripts/verifyApiPostmanSync.mjs" -s ./api-cases.json -p ./postman-spec.json` (hoặc `-c ./out.postman_collection.json`).
- **Đọc & tóm tắt file JSON có vị trí cho agent:** `node "$SKILL_DIR/scripts/inspectJsonSpec.mjs" -f ./target.json` (hỗ trợ `--sheet`, `--folder`, `--section`, `--req-id`, `--key`, `--index`, `--full`, `--format text`).
- **Kiểm tra & cập nhật/xóa nội dung JSON theo vị trí:** `node "$SKILL_DIR/scripts/updateJsonSpec.mjs" -f ./target.json --op <add|update|delete> ...` (hoặc `-p ./patch.json`, `--dry-run`).

## Lỗi thường gặp

- **Truyền JSON tiếng Việt qua `--input-json` trên PowerShell:** Dễ lỗi dấu `"` và encoding. Luôn ghi ra file `.json` **UTF-8 không BOM** rồi truyền qua `--input-file` (tránh `Set-Content -Encoding UTF8` trên PowerShell 5.1 vì có BOM).
- **Dư dấu `;` ở cuối `--output`:** Không để dính `;` vào tham số `-o`.
- **Copy nguyên `executedDate` từ file mẫu:** Bỏ qua trường ngày ở root để script tự lấy ngày hiện tại `YYYY/MM/DD`.
