# Approval Workflow Module

Quản lý vòng đời duyệt thay đổi dữ liệu cho các module nghiệp vụ trước khi đồng bộ sang môi trường production.

## Tài liệu liên quan

- Danh mục endpoint đầy đủ: [apiReference.md](./apiReference.md)
- Quy tắc xử lý nghiệp vụ backend: [backendProcessingRules.md](./backendProcessingRules.md)
- Đặc tả schema approval và model nghiệp vụ: [dataModelReference.md](./dataModelReference.md)

## Module Structure

```text
src/services/approval/
├── approvalService.js
├── approvalStagingService.js
├── approvalBatchService.js
├── approvalConfig.js
├── request/
│   ├── requestCrudService.js
│   ├── requestReviewService.js
│   └── requestTargetResolverService.js
├── apply/
│   ├── announcement/
│   ├── banner/
│   ├── dictionary/
│   ├── exam/
│   ├── essay/
│   ├── lesson/
│   ├── question/
│   ├── topic/
│   └── videoAds/
├── staging/
│   ├── announcement/
│   ├── banner/
│   ├── dictionary/
│   ├── exam/
│   ├── essay/
│   ├── lesson/
│   ├── question/
│   ├── topic/
│   └── videoAds/
├── rollback/
│   ├── rollbackBuilderService.js
│   └── rollbackExecutionService.js
└── core/
    ├── changeTargetMapService.js
    ├── presentationService.js
    ├── queryHelperService.js
    └── sharedService.js
```

## Data Model (Mongoose)

### 1. Change Request (`change_requests`)

- `requestId`: mã nghiệp vụ duy nhất.
- `module`: `question | essay | exam | dictionary | topic | lesson | announcement | banner | video_ad`.
- `operation`: `CREATE | UPDATE | DELETE`.
- `status`: `PENDING | APPROVED | REJECTED | APPLIED | FAILED`.
- `targetId`: id bản ghi đích.
- `payload`: dữ liệu thao tác.
- `preview.before` / `preview.after`: snapshot phục vụ review.
- `review`: người duyệt, thời điểm duyệt, reviewNote.
- `apply`: thông tin áp dụng production, lỗi gần nhất.
- `rollback`: trạng thái rollback khi từ chối hoặc apply lỗi.

### 2. Import Batch (`import_batches`)

- `batchId`: mã lô import.
- `module`: module của lô.
- `batchType`: `IMPORT_QUESTION | IMPORT_DICTIONARY`.
- `status`: `PENDING_ALL | PENDING_PARTIAL | APPLIED_ALL | REJECTED_ALL | PARTIAL_DONE`.
- `summary`: tổng hợp số lượng `pending/applied/rejected/failed`.
- `action jobs` (in-memory): trạng thái `pending | running | completed | failed`.

### 3. Change Target Map (`change_target_maps`)

- Lưu ánh xạ id giữa môi trường stage và production.
- Dùng để resolver đúng target khi retry hoặc apply chéo module.

## Capabilities

### 1. Stage trước khi duyệt

- Mọi thay đổi hợp lệ được ghi trước vào môi trường test/staging.
- Hệ thống tạo snapshot `before/after` để reviewer so sánh.

### 2. Duyệt theo request

- Duyệt từng request độc lập.
- Từ chối request có lưu review note.
- Retry request `FAILED`.

### 3. Duyệt theo lô import

- Duyệt toàn bộ hoặc chọn lọc request trong lô.
- Hỗ trợ chế độ:
  - `strict`: lỗi một phần có thể dừng toàn bộ tùy logic action.
  - `best_effort`: xử lý tối đa phần hợp lệ.

### 4. Xử lý nền cho batch lớn

- Endpoint batch action hỗ trợ `async=true`.
- Frontend poll trạng thái job qua endpoint riêng.

### 5. Rollback và theo dõi lỗi

- Khi reject hoặc apply lỗi, rollback service xử lý khôi phục trạng thái dữ liệu theo module.
- Lỗi áp dụng được ghi vào `apply.lastError` để phục vụ retry và phân tích.

## Endpoints (Summary)

Base URL: `http://localhost:4000/api/approval`

### 1. GET /change-requests — Danh sách request duyệt

Access: `admin`

**Query Parameters (Optional)**: `status`, `module`, `operation`, `search`, `page`, `limit`.

**Response `200` mẫu**:

```json
{
  "data": {
    "items": [
      {
        "requestId": "10d0af3a-053b-4e5b-838a-ba5cde92c7b1",
        "module": "dictionary",
        "operation": "UPDATE",
        "status": "FAILED",
        "targetLabel": "Thuật ngữ: Bật tự động chú thích hàng loạt (645 thuật ngữ)"
      }
    ],
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
}
```

### 2. GET /change-requests/:requestId — Chi tiết request

Access: `admin`

**Response `200` mẫu**:

```json
{
  "data": {
    "requestId": "10d0af3a-053b-4e5b-838a-ba5cde92c7b1",
    "module": "dictionary",
    "operation": "UPDATE",
    "status": "FAILED",
    "preview": {
      "before": { "action": "bulk_auto_annotate", "enabled": false },
      "after": { "action": "bulk_auto_annotate", "enabled": true }
    },
    "apply": {
      "lastError": "Không tìm thấy thuật ngữ phù hợp trên production để cập nhật."
    }
  }
}
```

### 3. POST /change-requests/:requestId/approve — Duyệt request

Access: `admin`

**Request Body**:

```json
{
  "reviewNote": "Dữ liệu hợp lệ, cho phép đồng bộ."
}
```

**Response `200` mẫu**:

```json
{
  "message": "Đã duyệt và áp dụng thay đổi thành công.",
  "data": {
    "requestId": "10d0af3a-053b-4e5b-838a-ba5cde92c7b1",
    "status": "APPLIED"
  }
}
```

### 4. POST /change-requests/:requestId/reject — Từ chối request

Access: `admin`

**Request Body**:

```json
{
  "reviewNote": "Dữ liệu chưa đúng nghiệp vụ."
}
```

### 5. POST /change-requests/:requestId/retry — Duyệt lại request lỗi

Access: `admin`

**Request Body**:

```json
{
  "reviewNote": "Thử đồng bộ lại sau khi đã bổ sung dữ liệu phụ thuộc."
}
```

### 6. GET /import-batches — Danh sách lô import

Access: `admin`

**Query Parameters (Optional)**: `status`, `module`, `batchType`, `search`, `page`, `limit`.

### 7. GET /import-batches/:batchId — Chi tiết lô import

Access: `admin`

### 8. POST /import-batches/:batchId/approve-all — Duyệt toàn bộ lô

Access: `admin`

**Request Body**:

```json
{
  "reviewNote": "Duyệt toàn bộ bản ghi hợp lệ.",
  "mode": "best_effort",
  "async": false
}
```

### 9. POST /import-batches/:batchId/reject-all — Từ chối toàn bộ lô

Access: `admin`

### 10. POST /import-batches/:batchId/approve-selected — Duyệt chọn lọc

Access: `admin`

**Request Body**:

```json
{
  "reviewNote": "Duyệt các request đã kiểm tra.",
  "mode": "best_effort",
  "async": true,
  "requestIds": [
    "9568b641-a8ab-4541-8c2c-5dba54ecf4b2",
    "ae76ac35-89b4-4fb5-b69c-29946f76d3b0"
  ]
}
```

**Response `202` mẫu (async)**:

```json
{
  "message": "Đã nhận yêu cầu xử lý lô duyệt. Hệ thống đang xử lý nền.",
  "data": {
    "jobId": "6ccf1f56-2fd0-42b8-99e9-4e58f316b5af",
    "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
    "action": "approve-selected",
    "requestIds": [
      "9568b641-a8ab-4541-8c2c-5dba54ecf4b2",
      "ae76ac35-89b4-4fb5-b69c-29946f76d3b0"
    ],
    "status": "pending",
    "mode": "async",
    "actionMode": "best_effort"
  }
}
```

### 11. POST /import-batches/:batchId/reject-selected — Từ chối chọn lọc

Access: `admin`

### 12. GET /import-batches/:batchId/action-jobs/:jobId — Trạng thái job nền

Access: `admin`

**Response `200` mẫu**:

```json
{
  "message": "Đã lấy trạng thái job xử lý lô duyệt.",
  "data": {
    "jobId": "6ccf1f56-2fd0-42b8-99e9-4e58f316b5af",
    "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
    "action": "approve-selected",
    "mode": "best_effort",
    "requestIds": [
      "9568b641-a8ab-4541-8c2c-5dba54ecf4b2",
      "ae76ac35-89b4-4fb5-b69c-29946f76d3b0"
    ],
    "status": "completed",
    "createdAt": 1776731261456,
    "startedAt": 1776731261498,
    "finishedAt": 1776731261844,
    "expiresAt": 1776734861844,
    "result": {
      "batch": {
        "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
        "status": "PARTIAL_DONE"
      },
      "operation": {
        "mode": "best_effort",
        "halted": false,
        "applied": 73,
        "failed": 1,
        "skipped": 0,
        "total": 74
      }
    },
    "error": null
  }
}
```

## Security & RBAC

### Authentication

- Toàn bộ endpoint approval bắt buộc access token hợp lệ.
- Các endpoint approval được mount sau middleware `authenticate`.

### Permissions

- Tất cả endpoint approval dùng `authorize(['admin'])`.
- Tài khoản `law` không được thao tác duyệt.

## Business Logic Notes

- Approval chỉ chạy khi `APPROVAL_ENABLED=true`.
- Module nào đi qua approval phụ thuộc `APPROVAL_MODULES`.
- Request có thể ở trạng thái `APPROVED` nhưng `FAILED` khi apply production bị lỗi phụ thuộc dữ liệu.
- Retry không tạo request mới, cập nhật lại request cũ để giữ vết nghiệp vụ nhất quán.
- Với import, `batchStt` được lưu theo dòng file để đối chiếu lỗi chính xác.

## Performance considerations

### Indexing

- `change_requests`: index theo `status`, `createdAt`, `module`, `batchId`.
- `import_batches`: index theo `status`, `module`, `createdAt`.
- `change_target_maps`: index theo cặp `module` + `testTargetId`/`productionTargetId`.

### Query optimization

- Dùng lọc + phân trang ở tầng DB cho danh sách request/batch.
- Với lô lớn, bật `async` để chạy nền và giảm thời gian chờ HTTP.
- Mỗi job lưu trạng thái tiến độ để frontend poll thay vì mở kết nối dài.

## Failure Diagnosis

### 1. Request `FAILED` sau khi đã `APPROVED`

Nguyên nhân thường gặp:

- Bản ghi đích không còn tồn tại trên production tại thời điểm apply.
- Bản ghi chỉ tồn tại ở production nhưng chưa được đồng bộ map sang test (`change_target_maps` thiếu).
- Dữ liệu phụ thuộc thay đổi thứ tự apply giữa các request trong cùng batch.

Hướng kiểm tra:

1. Mở chi tiết request tại `/approval/change-requests/:requestId`.
2. Kiểm tra `apply.lastError`, `module`, `operation`, `targetId`.
3. Đối chiếu `change_target_maps` theo `module + productionTargetId/testTargetId`.
4. Retry request sau khi đã bổ sung dữ liệu phụ thuộc.

### 2. Batch action chạy async nhưng FE không thấy kết quả

Checklist:

1. Kiểm tra response `202` có `jobId`.
2. Poll đúng endpoint `GET /approval/import-batches/:batchId/action-jobs/:jobId`.
3. Nếu job `failed`, đọc `error.message`.
4. Nếu job hết TTL, FE cần gọi lại danh sách batch/request để lấy trạng thái bền vững trong DB.

### 3. Quy tắc nhất quán giữa review và apply

- `reviewNote` chỉ ghi nhận lịch sử duyệt, không thay đổi payload.
- `retry` luôn dùng payload đã lưu trong request, không tự đọc lại dữ liệu client.
- Khi reject, hệ thống ưu tiên rollback dữ liệu test trước khi cập nhật trạng thái kết luận.
