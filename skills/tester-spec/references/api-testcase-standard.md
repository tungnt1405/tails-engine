# Quy Chuẩn Thiết Kế Test Case API & Postman Collection

Tài liệu này quy định chuẩn thiết kế **Sheet Test Case API** (theo mẫu `API_MB_Register_Face_Id`) và **Postman Collection + Environment** (theo chuẩn `DATN_API_Collection` / `DATN_Environment_Production`).

> **Tài liệu liên quan (API):** [writing-rules.md](writing-rules.md) · [test-data-checklist.md](test-data-checklist.md) · Mẫu JSON: [sample-api-testcase-input.json](../templates/sample-api-testcase-input.json), [sample-postman-input.json](../templates/sample-postman-input.json)

---

## 1. Bố cục chuẩn của 1 Sheet Test Case API

Mỗi sheet tương ứng với **01 API endpoint** (hoặc 01 nhóm API cùng resource), sử dụng **Header dùng chung** (Dòng 1–8) và **Bảng Test Case API** (Từ Dòng 10 trở đi, đóng băng ở dòng 11):

### 1.1. Header dùng chung (Dòng 1–8, nền nhãn `#FFDEEAF6`)
- **Thông tin chung (Dòng 1–4):** `Test Level` (giá trị đặc tả nêu, vd `Integration Test`; để trống nếu đặc tả không nêu), `Function/Module` (tên API/Endpoint), `Creator`, `Create date` (`YYYY/MM/DD`), `Reviewer`, `Review date`, `Test environment` (`Postman` khi đặc tả nêu).
- **Thống kê tự động (Dòng 5–8):**
  - `Classification`: `Normal` (`N`), `Abnormal` (`A`), `Boundary` (`B`), `Total` (`=SUM(...)`).
  - `Test Result`: `Pass`, `Fail`, `Untested`, `N/A`, `Total` (`=SUM(...)`) cho `Round 1` (dòng 7) và `Round 2` (dòng 8).
  - **Bảng màu thống nhất:**
    - Tiêu đề/Header: `#FFDEEAF6`
    - Kết quả: `Pass`/`Passed` (`#FF51FFA9`), `Fail`/`Failed` (`#FFFF000B`), `Pending`/`Untested` (`#FFFFA551`), `Reject`/`Rejected` (`#FFC8D7DE`), `N/A` (`#FFEFEFEF`)
    - Nhóm `Type` (`N` / `A` / `B`): `#FF74DCDC`
  - Khi xuất `.xlsx`/`.xls` kèm cờ `--with-report` (`-r`), script sinh thêm 2 sheet đầu workbook là `Record of change` và `Test Report` (tham chiếu tự động số liệu từ các sheet API).

### 1.2. Bảng danh sách Test Case API (Dòng 10–11 tiêu đề `#FFDEEAF6`, dữ liệu từ Dòng 12)
Gồm **17 cột (`A` → `Q`)**:
- `A`: `#` (công thức `=ROW()-11`)
- `B`: `ReqID` (Mã định danh theo nhóm, vd: `FUNC-SUCCESS-01`, `METHOD-01`, `AUTH-01`, `HEADER-01`, `VALID-01`, `BIZ-01`, `SEC-XSS-01`, `SERVER-01`, `NOTFOUND-01`)
- `C`: `Description` (Mô tả mục tiêu test case)
- `D`: `Pre-Condition` (Method, URL/Endpoint, trạng thái auth/session, dữ liệu nền DB)
- `E`: `Step/Procedure` (Headers, Query/Path params, Request Body JSON/form-data, thao tác Send)
- `F`: `Expected Result/Output` (HTTP Status Code + JSON schema/errorCode/message + side-effect DB/response time)
- `G`: `Type` (`N` = Normal, `A` = Abnormal, `B` = Boundary)
- `H`–`L`: `Round 1` (`Result`, `Actual Result/Output`, `PIC`, `Confirm Date (MM/DD)`, `Bug ID`)
- `M`–`Q`: `Round 2` (`Result`, `Actual Result/Output`, `PIC`, `Confirm Date (MM/DD)`, `Bug ID`)

### 1.3. Cách chia nhóm & Bộ Test Case tối thiểu cho 1 API
Một API bắt buộc phủ đủ **7 nhóm** sau:
1. `FUNC-SUCCESS` (`N`): Happy path đầy đủ tham số hợp lệ, filter/pagination/sort (nếu là GET list).
2. `METHOD` (`A`): Gửi sai HTTP method (vd: POST vào endpoint GET, GET vào endpoint POST).
3. `AUTH` (`A`): Thiếu token/cookie, token hết hạn, token sai chữ ký, hoặc sai role/quyền (`401` / `403`).
4. `HEADER` (`A`): Thiếu hoặc sai header bắt buộc (`Content-Type`, `Accept`, `device-id`, `X-XSRF-TOKEN`...).
5. `VALID` (`A`/`B`): Thiếu trường bắt buộc (`422`), sai kiểu dữ liệu, biên độ dài (`< min`, `= min`, `= max`, `> max`), giá trị âm/0, khóa ngoại không tồn tại, trùng dữ liệu (`409`/`422`).
6. `NOTFOUND` / `BIZ` (`A`): Resource ID không tồn tại (`404`), sai URL/route, hoặc vi phạm luồng nghiệp vụ (vd: hủy đơn đã hoàn thành, áp dụng mã hết hạn).
7. `SEC` & `SERVER` (`A`): XSS/SQLi payload trong input, CSRF bypass (với web route), và mô phỏng/kiểm tra xử lý lỗi `500` (`CM0000`).

---

## 2. Cấu trúc JSON đầu vào cho Sheet API (`generateTestCaseFile.mjs`)

```json
{
  "testLevel": "Integration Test",
  "creator": "QA",
  "createDate": "2026/12/13",
  "reviewer": "Lead QA",
  "testEnvironment": "Postman",
  "sheets": [
    {
      "sheetType": "api",
      "sheetName": "API_Product_Create",
      "moduleName": "POST /api/products",
      "apiCases": [
        {
          "reqId": "FUNC-SUCCESS-01",
          "description": "Tạo sản phẩm thành công với đầy đủ dữ liệu hợp lệ",
          "preCondition": "- Method: POST\n- URL: {{base_url}}/api/products\n- Đã đăng nhập Admin (Bearer Token hợp lệ)",
          "steps": "1. Nhập Headers: Accept: application/json, Authorization: Bearer {{access_token}}\n2. Nhập Body JSON hợp lệ\n3. Click [Send]",
          "expectedResult": "Status: 201 Created\nResponse trả về object sản phẩm vừa tạo với product_id",
          "type": "N",
          "round1": {
            "result": "Pass",
            "actualResult": "",
            "pic": "QA",
            "confirmDate": "12/13",
            "bugId": ""
          }
        }
      ]
    }
  ]
}
```

---

## 3. Quy chuẩn Postman Collection & Environment (`generatePostmanFiles.mjs`)

Khi test API, **bắt buộc** sinh đồng thời 2 file import trực tiếp vào Postman:
1. **`*.postman_collection.json` (Schema v2.1.0):**
   - Tổ chức theo thư mục rõ ràng: `00. Auth / Setup` -> `01..N. <Resource> REST API` -> `Security Tests`.
   - Tên request gắn `[ReqID]` trùng khớp 1-1 với cột `ReqID` trong Sheet (vd: `[FUNC-SUCCESS-01] Create Product (Valid)`).
   - **Khi nào tách mỗi case 1 request độc lập:** Các case khác nhau về HTTP Method, URL, Auth/Header, Payload lỗi (`401`, `404`, `422`, XSS/CSRF) hoặc dùng để chạy Collection Runner / Newman báo cáo pass/fail từng case.
   - **Khi nào gom nhóm / dùng chung request:** Các bộ test data cùng cấu trúc payload & cùng kỳ vọng schema (data-driven bằng CSV/JSON trong Collection Runner), hoặc các optional filter query bật/tắt trên cùng 1 endpoint `GET`.
   - Mỗi request có `event` (`test`) kiểm tra status code, JSON schema/property, XSS safety và tự lưu biến môi trường (`pm.environment.set(...)`).
2. **`*.postman_environment.json`:**
   - Khởi tạo ngay từ lúc setup collection.
   - Biến bắt buộc: `base_url`, biến auth (`access_token` hoặc `csrf_token`/`xsrf_token`, đánh dấu `type: "secret"` cho password/token), và biến ID tài nguyên dùng chuỗi request (`product_id`, `category_id`, `order_id`...).
   - **An toàn credential:** Không hỏi hoặc ghi mật khẩu/token thật của người dùng vào `postman-spec.json` hay `*.postman_environment.json`. Mọi biến `type: "secret"` luôn để `"value": ""` (rỗng) để người dùng tự điền trực tiếp trong Postman sau khi import.
