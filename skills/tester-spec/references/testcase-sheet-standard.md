# Tài Liệu Thiết Kế Test Case (Test Case Sheet Standard)

Tài liệu này quy định cấu trúc chuẩn để xây dựng một workbook/sheet test case UI/Màn hình hoàn chỉnh (hỗ trợ xuất ra `.xlsx`, `.xls`, `.csv`), được tổng quát hóa từ quy chuẩn thực tế của các màn hình chức năng.

> **Tài liệu liên quan (UI):** [writing-rules.md](writing-rules.md) · [bva-and-control-checklists.md](bva-and-control-checklists.md) · [project-types-and-hotspots.md](project-types-and-hotspots.md) · [test-data-checklist.md](test-data-checklist.md) · Mẫu JSON: [sample-testcase-input.json](../templates/sample-testcase-input.json)

---

## 1. Bố cục tổng thể của một Sheet Test Case

Mỗi sheet tương ứng với **01 màn hình hoặc 01 chức năng lớn** (hoặc 01 API endpoint khi dùng `sheetType: "api"`, xem [api-testcase-standard.md](api-testcase-standard.md)), sử dụng **Header dùng chung** (Dòng 1–8) theo chuẩn `API_MB_Register_Face_Id`, được đóng băng tiêu đề ở **dòng 10** (`frozenRows = 10` cho UI, `11` cho API) và chia thành **2 vùng chính**:

### 1.1. Vùng Header Tổng Quan Dùng Chung (Dòng 1 – Dòng 8)

Dùng chung cho cả sheet UI/Màn hình và sheet API để tóm tắt thông tin kiểm thử và tự động thống kê tiến độ theo vòng test (`Round 1`, `Round 2`):

- **Dòng 1–4 (Thông tin chung, nền nhãn `#FFDEEAF6`, giá trị nền trắng):**
  - Dòng 1: `Test Level` (`System Test` / `Integration Test` / giá trị đặc tả nêu) | `Function/Module` (tên module / màn hình / endpoint). Chỉ điền `Test Level`/`Test environment` khi đặc tả hoặc người dùng nêu rõ; nếu không, để trống — report dùng tiêu đề `Test Report` thay vì tự suy đoán level.
  - Dòng 2: `Creator` (người tạo) | `Create date` (`YYYY/MM/DD`)
  - Dòng 3: `Reviewer` (người review) | `Review date` (`YYYY/MM/DD`)
  - Dòng 4: `Test environment` (vd: `Chrome (dev), Firefox, Safari (PC)` cho UI hoặc `Postman` cho API)
- **Dòng 5–8 (Thống kê `Classification` & `Test Result`, tiêu đề nền `#FFDEEAF6`):**
  - Dòng 5: `Classification` | `Test Result`
  - Dòng 6: `Round` | `Normal` | `Abnormal` | `Boundary` | `Total` | `Pass` | `Fail` | `Untested` | `N/A` | `Total`
  - Dòng 7–8 (`Round 1`, `Round 2`): Tự động đếm bằng `COUNTIF` và `SUM` từ vùng dữ liệu bảng bên dưới.

---

> **Sheet báo cáo tổng hợp (`Record of change` & `Test Report`):** Mặc định **không** tạo 2 sheet này. Chỉ khi người dùng yêu cầu xuất kèm báo cáo tổng hợp thì truyền thêm cờ `--with-report` (`-r`) vào `generateTestCaseFile.mjs` (lưu ý `Test Report` tự động đọc `D7:N7` và `D8:N8` từ từng sheet qua `INDIRECT`, áp dụng thống nhất cho cả sheet UI và sheet API).

---

### 1.2. Vùng Bảng Danh Sách Test Case (Từ Dòng 10 trở đi)

Dòng 10 là dòng tiêu đề bảng gồm **19 cột (`A` → `S`)**, tô nền xanh dương nhạt `#FFDEEAF6` (đồng bộ chuẩn `API_MB_Register_Face_Id`), chữ đậm. Các cột có dấu `(*)` là **bắt buộc**.


| Cột | Tên cột chuẩn         | Bắt buộc | Mô tả & Quy ước                                                                                                                                                                   |
| :--- | :--------------------- | :--------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `A` | `TC ID`               | Có       | Dùng công thức tự tăng: `="TC-"&ROW()-{offset}` (mặc định offset = `10` hoặc `11` tùy số dòng tiêu đề khu vực phía trên) để tránh trùng ID khi chèn dòng.                         |
| `B` | `Screen/Function(*)`  | Có       | Tên màn hình hoặc chức năng. Có thể merge theo chiều dọc cho toàn bộ khu vực `GUI` hoặc `Function`.                                                                               |
| `C` | `Big item`            | Có       | Nhóm chức năng lớn (`GUI`, `Flow`, `Check Initial`, tên control như `Textbox Họ tên`, `Dropdown list Phòng Ban`, `Check gridview`, `Other cases`...).                             |
| `D` | `Medium item`         | Tùy cấp  | Nhánh con trong `Big item` (`Valid`, `Invalid`, `Event icon (i)`, `Check Data`, `Check searchbar`...). Bỏ trống nếu case đơn cấp.                                                 |
| `E` | `Test Object(*)`      | Có       | *(Tương đương cột `Small item`)* Mô tả ngắn gọn đối tượng hoặc tình huống kiểm thử cụ thể.                                                                                        |
| `F` | `Pre-condition`       | Khi có   | Điều kiện tiên quyết trước khi thực hiện bước 1 (vd: `Account đang hoạt động`, `Email chưa tồn tại`, `Đăng nhập quyền Admin`).                                                    |
| `G` | `Test data`           | Khi có   | Dữ liệu đầu vào cụ thể (vd: `user@@gmail.com`, `<script>alert(1)</script>`, chuỗi vượt quá `maxlength`).                                                                          |
| `H` | `Steps`               | Có       | Đánh số thứ tự từng bước rõ ràng (`1.`, `2.`, `3.`). Với màn hình Chỉnh sửa, bước đầu luôn là xóa dữ liệu cũ của trường đang sửa.                                                 |
| `I` | `Expected Result (*)` | Có       | Đánh số tương ứng với bước tạo ra kết quả. Nêu rõ: kết quả xử lý, mã message `[MSG-...]`, nội dung/màu sắc/vị trí message, màn hình chuyển tới, hoặc link design Figma (cho GUI). |
| `J` | `Test case Type`      | Nên có   | Phân loại kỹ thuật: `GUI`, `Normal case`, `Abnormal case`, `Boundary` (hoặc `Boundary case`).                                                                                        |
| `K` | `Priority`            | Nên có   | Mức độ ưu tiên: `High`, `Medium`, `Low`.                                                                                                                                          |
| `L` | `Chrome`              | Khi test | Kết quả thực thi trên Chrome: `Passed`, `Failed`, `Pending`, `Reject`, `N/A`.                                                                                                      |
| `M` | `Firefox`             | Khi test | Kết quả thực thi trên Firefox.                                                                                                                                                    |
| `N` | `Safari (PC)`         | Khi test | Kết quả thực thi trên Safari PC.                                                                                                                                                  |
| `O` | `Safari (iOS)`        | Khi test | Kết quả thực thi trên Safari iOS.                                                                                                                                                 |
| `P` | `Chrome (Android)`    | Khi test | Kết quả thực thi trên Chrome Android.                                                                                                                                             |
| `Q` | `Executed Date (*)`   | Khi test | Ngày thực thi, định dạng `YYYY/MM/DD`.                                                                                                                                            |
| `R` | `Tester (*)`          | Khi test | Tên người thực thi test case.                                                                                                                                                     |
| `S` | `Note`                | Không    | Link ticket bug (Jira/Redmine), ghi chú `Q&A`, lý do `Pending` hoặc thay đổi requirement.                                                                                         |


---

## 2. Quy chuẩn màu sắc thống nhất & định dạng

Tất cả các sheet (`Record of change`, `Test Report`, Sheet UI, Sheet API) dùng **cùng một bảng màu thống nhất**:

| Nhóm | Thành phần / Giá trị | Mã màu HEX (ARGB) | Mô tả sử dụng |
| :--- | :--- | :--- | :--- |
| **Tiêu đề (Thống nhất 1 màu)** | Nhãn Header, Tiêu đề bảng, Header `Record of change`, Tiêu đề/Header/Total `Test Report` | `#FFDEEAF6` | Xanh dương nhạt thống nhất, chữ đen đậm |
| **Phân khu** | Dòng phân khu (`GUI`, `Function`) | `#FFB6D7A8` | Xanh lá, đánh dấu ranh giới giữa phần `GUI` và `Function` |
| **Kết quả (`Result`)** | `Pass` / `Passed` | `#FF51FFA9` | Xanh lá nổi bật |
| | `Fail` / `Failed` | `#FFFF000B` | Đỏ nổi bật (cần kiểm tra lại) |
| | `Pending` / `Untested` | `#FFFFA551` | Cam nổi bật |
| | `Reject` / `Rejected` | `#FFC8D7DE` | Xám xanh |
| | `N/A` | `#FFEFEFEF` | Xám nhạt |
| **Nhóm Testcase (`Test case Type` / `Type`)** | `GUI`, `Normal case` / `N`, `Abnormal case` / `A`, `Boundary` / `B` | `#FF74DCDC` | Xanh ngọc thống nhất cho nhóm test case |
| **Nhóm Priority (`Priority`)** | `High` | `#FFFF000B` | Đỏ nổi bật (ưu tiên cao) |
| | `Medium` | `#FFFFA551` | Cam nổi bật |
| | `Low` | `#FF51FFA9` | Xanh lá |
| **Khác** | Vùng giá trị Summary & ô dữ liệu thường | `#FFFFFFFF` | Nền trắng, viền mảnh (`#FFBFBFBF`) |
| | Định dạng ngày | `YYYY/MM/DD` | Áp dụng cho `Create date`, `Review date` và cột `Executed Date` |

---

## 2.1. Multi-sheet Report (`--with-report` / `-r`)

Khi xuất `.xlsx` hoặc `.xls` kèm cờ `--with-report` (`-r`), script tự động tạo thêm 2 sheet đầu workbook:
1. **`Record of change`**: Theo dõi lịch sử phiên bản (`No`, `Effective Date`, `Version`, `PIC`, `Change Description`, `Reviewer`, `Approver`). Đọc từ `changeHistory` ở root JSON (nếu không truyền sẽ tự tạo dòng mặc định `1.0 - Create New`).
2. **`Test Report`**: Tổng hợp số liệu `Classification` (`Normal`, `Abnormal`, `Boundary`, `Total`) và `Test result` (`Pass`, `Fail`, `Untested`, `N/A`, `Progress %`) cho `Round 1` và `Round 2` bằng công thức `=INDIRECT(...)` tham chiếu tới từng sheet TC. Đọc thêm `projectName`, `projectManager`, `testLevel` ở root JSON.


---

## 3. Cách chia khu vực, phân nhóm & bộ Test Case tối thiểu

Mỗi sheet bắt buộc có **2 dòng ngăn cách khu vực**:

1. **Dòng phân khu `GUI`** (tô nền xanh lá `#FFB6D7A8`).
2. **Dòng phân khu `Function`** (tô nền xanh lá `#FFB6D7A8`).

### 3.1. Bộ Test Case tối thiểu cho 1 màn hình


| Khu vực      | `Big item`                                                                                       | Các nhóm / test case tối thiểu bắt buộc                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| :------------ | :------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **GUI**      | `GUI`                                                                                            | 1. So sánh giao diện tổng thể với thiết kế (vị trí, kích thước, màu sắc, icon, font chữ, bố cục header/body/footer).<br>2. Kiểm tra hiệu ứng hover trên link, button, icon.<br>3. Kiểm tra phóng to (&gt;100%), thu nhỏ (&lt;100%) và các độ phân giải màn hình theo spec.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Function** | `Flow`                                                                                           | Truy cập trực tiếp qua URL/paste link hoặc điều hướng từ menu/button màn hình trước.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Function** | `Check Initial`                                                                                  | Trạng thái mặc định khi mới load màn hình: Title, mô tả, placeholder, giá trị mặc định, trạng thái button (`active`/`disabled`), các cột bảng dữ liệu, thanh phân trang.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Function** | Từng thành phần UI (`Textbox`, `Dropdown`, `Button`, `Gridview`, `Pagination`, `Popup`, `Radio`) | - **Textbox:**<br> + `Valid`: `< maxlength`, `= maxlength`, ký tự hợp lệ (chữ/số/đặc biệt cho phép), `copy/paste` hợp lệ, `space` đầu/cuối (kiểm tra auto-trim).<br> + `Invalid`: `> maxlength`, `copy/paste` vượt quá hoặc sai định dạng, để trống, chỉ nhập `space`, sai format, trùng dữ liệu (`đã tồn tại`), ký tự đặc biệt/emoji, `<HTML>`, `<Script>`.<br> + `Event`: Hover/bỏ hover icon `(i)` xem tooltip, ẩn/hiện mật khẩu.<br>- **Dropdown (có tìm kiếm):** `Event icon (i)`, `Check Data` (đủ option, không bị cắt chữ, chọn 1/nhiều/không chọn), `Check searchbar` (trống, có kết quả, không có kết quả, hoa/thường/số/đặc biệt/HTML/Script).<br>- **Gridview & Phân trang:** Hiển thị đúng/đủ dữ liệu từ DB, thứ tự sắp xếp mặc định, thao tác từng nút trên dòng, chuyển trang (`<<`, `<`, `>`, `>>`).<br>- **Button / Popup:** Click các nút hành động (`Lưu`, `Hủy`, `Thêm`, `Xuất file`), đóng/mở popup xác nhận. |
| **Function** | `Check màn hình ảnh hưởng`                                                                       | Kiểm tra dữ liệu sau khi thêm/sửa/xóa có đồng bộ đúng sang các màn hình liên quan.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Function** | `Other cases`                                                                                    | Điều hướng bàn phím (`Tab`, `Shift+Tab`, phím mũi tên), `Multi click` nút submit, `Ngắt kết nối mạng`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |


---

## 4. Cách đặt vấn đề & thông tin bắt buộc của 1 nhóm Test Case

Khi tách một màn hình thành các nhóm test case, cần đặt vấn đề theo **3 trục**:

1. **Theo vòng đời màn hình:** `Flow` → `Initial` → Từng control → `Màn hình ảnh hưởng` → `Other cases`.
2. **Theo từng control độc lập:** Mỗi trường nhập liệu/widget tách rõ 3 nhánh: `Event` (tương tác phụ), `Valid` (luồng đúng), `Invalid` (luồng lỗi).
3. **Theo biên dữ liệu & an toàn cơ bản:** Luôn kiểm tra giá trị biên (`< max`, `= max`, `> max`), khoảng trắng (`chỉ space`, `space đầu/cuối`), `copy/paste`, dữ liệu trùng, và chuỗi `<HTML>` / `<Script>`.

**4 thông tin bắt buộc phải xác định cho mỗi nhóm trước khi viết chi tiết:**

- Đối tượng kiểm thử (`Screen/Function` + `Big item`).
- Quy tắc hợp lệ / không hợp lệ (`Medium item`: kiểu ký tự, `maxlength`, bắt buộc nhập, trim space, format).
- Điều kiện tiên quyết chung (`Pre-condition`: quyền tài khoản, trạng thái dữ liệu nền).
- Danh sách điểm cần làm rõ (`Q&A`) với BA/Dev nếu spec còn thiếu (nội dung message, vị trí hiển thị inline hay toast, có auto-trim hay không).

---

## 5. Tiêu chí phân loại mức độ ưu tiên (`Priority`)


| Mức độ     | Tiêu chí phân loại                                                                                                                                                                                                                                                           | Ví dụ điển hình                                                                                                                       |
| :---------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| **High**   | - Luồng nghiệp vụ cốt lõi (**Happy path / Valid**) quyết định tính năng có hoạt động hay không.<br>- Validation bắt buộc và bảo mật chặn dữ liệu sai (`để trống`, `trùng khóa`, `HTML/Script`).<br>- Giao diện tổng thể màn hình chính (`GUI` khớp design, `Check Initial`). | Đăng nhập thành công/sai mật khẩu; Thêm/Sửa bản ghi hợp lệ; Tìm kiếm từ khóa chính; Kiểm tra UI chính khớp design và `Check Initial`. |
| **Medium** | - Biến thể dữ liệu hợp lệ/không hợp lệ ít phổ biến hơn (`= maxlength`, `copy/paste`, `space đầu/cuối`, kết hợp hoa+thường, chỉ nhập `space`).<br>- Tính năng phụ trợ: popup xác nhận nút `Hủy`, phân trang, xuất file định dạng chuẩn, responsive/zoom trình duyệt.          | Nhập đúng `= maxlength`; Kiểm tra auto-trim space đầu/cuối; Phóng to/thu nhỏ màn hình; Chuyển trang `<<`, `<`, `>`, `>>`.             |
| **Low**    | - Hành vi UI vi mô, tiện ích phụ hoặc tương tác ít ảnh hưởng luồng chính.<br>- Thao tác bàn phím (`Tab`, `Shift+Tab`, mũi tên), hover tooltip icon `(i)`, đổi con trỏ chuột, hyperlink mở tab mới, ngoại lệ hiếm gặp.                                                        | Hover/bỏ hover icon `(i)`; Di chuyển focus bằng `Tab`/`Shift+Tab`; Hover đổi con trỏ bàn tay; Click hyperlink mở tab mới.             |


---

## 6. Cấu trúc JSON đầu vào cho chương trình tạo Test Case

Chương trình hỗ trợ nhận file JSON (`--input-file`) hoặc chuỗi JSON trực tiếp (`--input-json`) theo cấu trúc sau:

```json
{
  "projectName": "Tên dự án",
  "projectManager": "Tên PM",
  "testLevel": "System Test",
  "tester": "NguyenVanA",
  "reviewer": "Lead QA",
  "approver": "PM",
  "executedDate": "2026/12/12",
  "browsers": ["Chrome (dev)", "Firefox", "Safari (PC)"],
  "changeHistory": [
    {
      "effectiveDate": "2026/12/12",
      "version": "1.0",
      "pic": "NguyenVanA",
      "description": "Create New",
      "reviewer": "Lead QA",
      "approver": "PM"
    }
  ],
  "sheets": [
    {
      "sheetName": "Tên sheet",
      "moduleName": "Tên module / màn hình",
      "screenFunction": "Tên màn hình/chức năng",
      "guiCases": [
        {
          "bigItem": "GUI",
          "mediumItem": "",
          "testObject": "Kiểm tra giao diện tổng thể",
          "preCondition": "",
          "testData": "",
          "steps": "1. Mở màn hình\n2. Đối chiếu với design",
          "expectedResult": "Hiển thị đúng thiết kế",
          "testCaseType": "GUI",
          "priority": "High",
          "chrome": "Passed",
          "firefox": "",
          "safariPc": "",
          "safariIos": "",
          "chromeAndroid": "",
          "executedDate": "",
          "tester": "",
          "note": ""
        }
      ],
      "functionCases": [
        {
          "bigItem": "Flow",
          "mediumItem": "",
          "testObject": "Truy cập màn hình",
          "preCondition": "",
          "testData": "",
          "steps": "1. Truy cập URL",
          "expectedResult": "Hiển thị đúng màn hình",
          "testCaseType": "Normal case",
          "priority": "High"
        }
      ]
    }
  ]
}
```