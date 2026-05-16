# CCMG Backend Module

Quản lý toàn bộ API backend cho hệ thống CCMG Admin, bao gồm xác thực quản trị, ngân hàng câu hỏi, đề thi, học liệu, từ điển, nội dung quảng bá và cơ chế duyệt thay đổi dữ liệu trước khi áp dụng sang production.

## Module Structure

```text
ccmg-admin-page-be/
├── package.json
├── README.md
├── docs/
│   └── backend/
│       ├── apiReference.md
│       ├── approvalWorkflow.md
│       ├── backendProcessingRules.md
│       └── dataModelReference.md
└── src/
    ├── index.js
    ├── config/              # Kết nối DB chính, DB approval, DB production, Firebase
    ├── controllers/         # Điều phối request/response theo module
    ├── middlewares/         # authenticate, authorize, validate, upload
    ├── models/              # Schema dữ liệu nghiệp vụ và approval
    ├── routes/              # Định nghĩa endpoint REST
    ├── services/            # Business logic theo module
    ├── validators/          # Joi schema cho body/query
    └── scripts/             # Script vận hành nội bộ
```

## Data Model (Mongoose)

### 1. Authentication

- `admins`
  - `username`, `passwordHash`, `displayName`
  - `roles`: `admin | law`
  - `isActive`, `createdAt`, `updatedAt`

### 2. Learning Content

- `questions`
  - `content`, `options[]`, `category`, `topicNumber`
  - `isLawUpdating`, `isPriority`, `explanation`, `youtubeUrl`, `annotations[]`
- `essays`
  - `content`, `category`, `topicNumber`, `keywords[]`
  - `isVerified`, `isLawUpdating`, `isPriority`, `annotations[]`
- `exams`
  - `name`, `category`, `type`, `time`, `questions[]`
- `topics`
  - `topicName`, `category`, `description`
- `lessons`
  - `lessonName`, `topicId`, `category`, `description`, `content`, `imageUrl`, `order`

### 3. Dictionary và Marketing

- `dictionaries`
  - `term`, `definition`, `autoAnnotateEnabled`
- `announcements`
  - `title`, `targetUrl`, `type`, `status`, `order`, `startDate`, `endDate`, `autoStartExecutedAt`, `autoEndExecutedAt`
- `banners`
  - `title`, `description`, `imageUrl`, `linkUrl`, `status`, `order`, `position`, `startDate`, `endDate`, `autoStartExecutedAt`, `autoEndExecutedAt`
- `video_ads`
  - `title`, `description`, `videoUrl`, `linkUrl`, `status`, `order`, `position`, `startDate`, `endDate`, `autoStartExecutedAt`, `autoEndExecutedAt`

### 4. Approval

- `change_requests`
  - `requestId`, `module`, `operation`, `status`, `payload`
  - `preview.before`, `preview.after`, `review`, `apply`, `rollback`
- `import_batches`
  - `batchId`, `module`, `batchType`, `status`, `summary`
- `change_target_maps`
  - map `testTargetId` ↔ `productionTargetId` để retry/apply chính xác

## Capabilities

### 1. Authentication & Session Control

- Đăng nhập bằng tài khoản quản trị.
- Cấp `accessToken` + `refreshToken` qua cookie bảo mật.
- Làm mới access token, đăng xuất phiên hiện tại, đăng xuất toàn bộ phiên.

### 2. Learning Content Management

- CRUD câu hỏi trắc nghiệm.
- CRUD câu hỏi tự luận.
- CRUD đề thi trắc nghiệm/tự luận.
- CRUD chủ đề và bài học theo danh mục.
- Import/confirm import câu hỏi trắc nghiệm theo file Excel.

### 3. Dictionary & Auto Annotation

- CRUD mục từ.
- Kiểm tra trùng thuật ngữ.
- Import dictionary theo file Excel.
- Bật/tắt auto annotate theo danh sách thuật ngữ.

### 4. Announcement, Banner, Video Ads

- CRUD nội dung hiển thị marketing.
- Kiểm tra trùng tiêu đề.
- Tự đồng bộ cờ hiển thị theo `startDate/endDate` qua cron job.

### 5. Approval Workflow

- Stage dữ liệu ở môi trường test trước khi duyệt.
- Duyệt/từ chối/retry theo request.
- Duyệt theo lô import (`approve-all`, `approve-selected`, ...).
- Hỗ trợ xử lý nền (`async`) để tránh timeout khi lô lớn.

## Endpoints (Summary)

Base URL: `http://localhost:4000`

### 1. POST /api/auth/login — Đăng nhập

Access: `Public`

**Request Body**:

```json
{
  "username": "admin",
  "password": "Password@123"
}
```

**Response `200`**:

```json
{
  "message": "Đăng nhập thành công.",
  "data": {
    "user": {
      "id": "6806f9e2d80b0a1f3d2cb4c1",
      "username": "admin",
      "displayName": "Admin Boss",
      "roles": ["admin"],
      "isActive": true
    }
  }
}
```

### 2. GET /api/categories/:category/questions — Danh sách câu hỏi trắc nghiệm

Access: `admin/law`

**Response `200`**:

```json
{
  "data": [
    {
      "id": "68073f56d80b0a1f3d2cb5a2",
      "content": "Nội dung câu hỏi",
      "category": "CO_SO",
      "options": [
        { "key": "A", "text": "Đáp án A", "isCorrect": true },
        { "key": "B", "text": "Đáp án B", "isCorrect": false }
      ],
      "isPriority": false,
      "isLawUpdating": false
    }
  ]
}
```

### 3. POST /api/categories/:category/questions/import — Quét file import

Access: `admin/law`

**Content-Type**: `multipart/form-data`

- `file`: file Excel/CSV
- `sheetName` (optional): tên sheet muốn quét

**Response `200`**:

```json
{
  "message": "Quét file import thành công",
  "data": {
    "previewId": "a7f1c0d8-71f7-4ef3-91b9-74b8f71c5e6e",
    "summary": {
      "total": 296,
      "valid": 74,
      "warnings": 71,
      "errors": 2,
      "skipped": 220
    }
  }
}
```

### 4. POST /api/categories/:category/questions/import/confirm — Xác nhận lưu import

Access: `admin/law`

**Request Body**:

```json
{
  "previewId": "a7f1c0d8-71f7-4ef3-91b9-74b8f71c5e6e",
  "async": true
}
```

**Response `200`** (approval tắt, `async=false`):

```json
{
  "message": "Lưu câu hỏi import thành công.",
  "data": {
    "summary": {
      "total": 296,
      "imported": 73,
      "created": 32,
      "updated": 41,
      "valid": 3,
      "savable": 74,
      "warnings": 71,
      "skipped": 221
    },
    "selectedSheet": "Cơ Sở",
    "sourceFileName": "data.xlsx"
  }
}
```

**Response `200`** (approval bật, `async=false`):

```json
{
  "message": "Đã gửi yêu cầu duyệt cho các câu hỏi import hợp lệ.",
  "data": {
    "summary": {
      "total": 296,
      "queued": 73,
      "created": 32,
      "updated": 41,
      "valid": 3,
      "savable": 74,
      "warnings": 71,
      "skipped": 221
    },
    "batch": {
      "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
      "module": "question",
      "batchType": "IMPORT_QUESTION",
      "status": "PENDING_ALL"
    },
    "selectedSheet": "Cơ Sở",
    "sourceFileName": "data.xlsx"
  }
}
```

**Response `202`** (chạy nền, `async=true`):

```json
{
  "message": "Đã nhận yêu cầu xác nhận import. Hệ thống đang xử lý nền.",
  "data": {
    "mode": "async",
    "jobId": "b7f7b3b8-2d46-4d96-b88d-9ea64d9a6d7b",
    "category": "CO_SO",
    "previewId": "a7f1c0d8-71f7-4ef3-91b9-74b8f71c5e6e",
    "status": "pending",
    "batch": {
      "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e"
    }
  }
}
```

### 5. POST /api/approval/change-requests/:requestId/approve — Duyệt một request

Access: `admin`

**Request Body**:

```json
{
  "reviewNote": "Duyệt theo dữ liệu nghiệp vụ."
}
```

**Response `200`**:

```json
{
  "message": "Đã duyệt và áp dụng thay đổi thành công.",
  "data": {
    "requestId": "10d0af3a-053b-4e5b-838a-ba5cde92c7b1",
    "status": "APPLIED"
  }
}
```

### 6. GET /api/approval/import-batches/:batchId/action-jobs/:jobId — Trạng thái job lô duyệt

Access: `admin`

**Response `200`**:

```json
{
  "message": "Đã lấy trạng thái job xử lý lô duyệt.",
  "data": {
    "jobId": "6ccf1f56-2fd0-42b8-99e9-4e58f316b5af",
    "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
    "action": "approve-selected",
    "mode": "best_effort",
    "requestIds": [
      "10d0af3a-053b-4e5b-838a-ba5cde92c7b1"
    ],
    "status": "completed",
    "result": {
      "batch": {
        "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
        "status": "PARTIAL_DONE"
      },
      "operation": {
        "mode": "best_effort",
        "applied": 73,
        "failed": 1,
        "total": 74
      }
    },
    "error": null
  }
}
```

## Tài liệu backend

- Danh sách API: [docs/backend/apiReference.md](./docs/backend/apiReference.md)
- Luồng duyệt dữ liệu: [docs/backend/approvalWorkflow.md](./docs/backend/approvalWorkflow.md)
- Quy tắc xử lý nghiệp vụ: [docs/backend/backendProcessingRules.md](./docs/backend/backendProcessingRules.md)
- Đặc tả schema dữ liệu: [docs/backend/dataModelReference.md](./docs/backend/dataModelReference.md)

## Security & RBAC

### Authentication

- Route công khai:
  - `POST /api/auth/login`
  - `POST /api/auth/refresh`
- Route còn lại yêu cầu đăng nhập qua:
  - Cookie `accessToken`, hoặc
  - Header `Authorization: Bearer <token>`
- Middleware bảo mật đang dùng:
  - `helmet`
  - `cors` theo `ALLOWED_ORIGINS`
  - `express-rate-limit` (global + auth limiter)

### Permissions

- `admin`:
  - toàn quyền tất cả module
  - bắt buộc cho user management và approval
- `law`:
  - được thao tác nhóm học liệu/từ điển theo route cho phép

## Business Logic Notes

- Nếu `APPROVAL_ENABLED=true`, nhiều thao tác CRUD sẽ không áp dụng trực tiếp production mà tạo `change_request`.
- Import câu hỏi/từ điển có hai bước: `preview` rồi `confirm`.
- Khi approval bật, `confirm import` sẽ tạo batch duyệt và tách rõ dữ liệu staging/production.
- Cron job định kỳ tự bật/tắt `status` cho announcement/banner/video ads theo mốc thời gian.

## Performance considerations

### Indexing

- `change_requests`: index theo `status`, `module`, `batchId`, `createdAt`.
- `import_batches`: index theo `status`, `module`, `createdAt`.
- Các model nghiệp vụ đã dùng `_id` mặc định và index theo trường lọc chính như `category`, `topicNumber`, `term`.

### Query optimization

- Danh sách users hỗ trợ phân trang và tìm kiếm trên DB.
- Duyệt lô lớn có thể chạy `async` để tránh timeout request.
- Endpoint import sử dụng batch process, tránh ghi từng bản ghi rời rạc trên client.
