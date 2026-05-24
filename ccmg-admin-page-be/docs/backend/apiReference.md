# API Reference Module

Tài liệu tham chiếu API backend cho hệ thống CCMG Admin, viết theo cấu trúc module để đội frontend/backend cùng dùng trong phát triển và kiểm thử.

## Tài liệu liên quan

- Luồng duyệt dữ liệu: [approvalWorkflow.md](./approvalWorkflow.md)
- Quy tắc xử lý nghiệp vụ: [backendProcessingRules.md](./backendProcessingRules.md)
- Đặc tả schema dữ liệu: [dataModelReference.md](./dataModelReference.md)

## Module Structure

```text
src/
├── routes/
│   ├── authRoutes.js
│   ├── questionRoutes.js
│   ├── essayRoutes.js
│   ├── examRoutes.js
│   ├── topicRoutes.js
│   ├── lessonRoutes.js
│   ├── dictionaryRoutes.js
│   ├── announcementRoutes.js
│   ├── bannerRoutes.js
│   ├── videoAdRoutes.js
│   ├── userRoutes.js
│   ├── uploadRoutes.js
│   ├── validationRoutes.js
│   └── approvalRoutes.js
├── controllers/
│   ├── authController.js
│   ├── questionController.js
│   ├── essayController.js
│   ├── examController.js
│   ├── topicController.js
│   ├── lessonController.js
│   ├── dictionaryController.js
│   ├── announcementController.js
│   ├── bannerController.js
│   ├── videoAdController.js
│   ├── userController.js
│   ├── uploadController.js
│   ├── validationController.js
│   └── approvalController.js
└── validators/
    ├── authValidator.js
    ├── questionValidator.js
    ├── essayValidator.js
    ├── examValidator.js
    ├── adValidator.js
    ├── courseContentValidator.js
    ├── dictionaryValidator.js
    ├── announcementValidator.js
    ├── approvalValidator.js
    └── userValidator.js
```

## API Coverage Checklist

Bảng này đối chiếu trực tiếp từ `src/routes` và `src/index.js` để đảm bảo tài liệu đã bao phủ đủ endpoint đang được mount thực tế.

| Route File | Mount Prefix | Số endpoint |
|---|---|---:|
| `authRoutes.js` | `/api/auth` | 5 |
| `questionRoutes.js` | `/api` | 16 |
| `essayRoutes.js` | `/api` | 6 |
| `examRoutes.js` | `/api` | 14 |
| `topicRoutes.js` | `/api/categories/:category/topics` | 6 |
| `lessonRoutes.js` | `/api/categories/:category/topics/:topicId/lessons` | 5 |
| `dictionaryRoutes.js` | `/api` | 11 |
| `announcementRoutes.js` | `/api` | 6 |
| `bannerRoutes.js` | `/api/banners` | 5 |
| `videoAdRoutes.js` | `/api/video-ads` | 5 |
| `userRoutes.js` | `/api` | 4 |
| `uploadRoutes.js` | `/api/upload` | 1 |
| `validationRoutes.js` | `/api` | 1 |
| `approvalRoutes.js` | `/api` | 14 |

Ghi chú:
- Endpoint `GET /healthz` được khai báo trực tiếp trong `src/index.js` (không đi qua route file).
- Route approval chỉ được mount khi `APPROVAL_ENABLED=true`.

## Data Model (Response Contract)

### 1. Response Envelope phổ biến

- Dạng chuẩn:
  - `{"message": "...", "data": ...}`
- Dạng list có phân trang:
  - `{"data": [...], "pagination": {...}}` (module user)
  - `{"data": {"items": [...], "page": 1, "limit": 10, "total": 100, "totalPages": 10}}` (module approval)
- Dạng dữ liệu trực tiếp:
  - `{...}` hoặc `[...]` (topic/lesson/banner/video-ads)
- Dạng check duplicate:
  - `{"exists": true|false}` hoặc `{"exists": ..., "action": ..., "targetId": ..., "message": ...}`

### 2. Quy ước trạng thái approval

- `change_requests.status`: `PENDING | APPROVED | REJECTED | APPLIED | FAILED`
- `import_batches.status`: `PENDING_ALL | PENDING_PARTIAL | APPLIED_ALL | REJECTED_ALL | PARTIAL_DONE`
- `action jobs.status`: `pending | running | completed | failed`

### 3. Quy ước lỗi API

- Mọi lỗi đều trả JSON theo dạng:
  - `{"message":"..."}`
  - Có thể kèm `details` khi lỗi validation hoặc lỗi nghiệp vụ theo field.
- Mã lỗi thường gặp:
  - `400`: dữ liệu gửi lên không hợp lệ.
  - `401`: chưa đăng nhập/phiên hết hạn.
  - `403`: không đủ quyền.
  - `404`: không tìm thấy tài nguyên.
  - `409`: xung đột dữ liệu (ví dụ trùng tên/trùng thuật ngữ).
  - `500`: lỗi hệ thống.

## Capabilities

### 1. Authentication

- Đăng nhập, làm mới token, lấy user hiện tại, đăng xuất một phiên hoặc toàn bộ phiên.

### 2. Learning Content

- Quản lý câu hỏi trắc nghiệm, câu hỏi tự luận, bộ đề, chủ đề và bài học.
- Hỗ trợ import/export câu hỏi trắc nghiệm.

### 3. Dictionary & Annotation

- Quản lý thuật ngữ, import từ file, xác nhận import.
- Bật/tắt auto annotate đơn lẻ hoặc hàng loạt.

### 4. Marketing Content

- Quản lý announcement, banner, video ads.
- Hỗ trợ check duplicate theo tiêu đề.

### 5. Approval Workflow

- Stage dữ liệu trước khi đồng bộ production.
- Duyệt/từ chối/retry theo request hoặc theo lô import.
- Hỗ trợ xử lý nền cho batch action (`async=true`).

## Security & RBAC

### Authentication

- Route public: `POST /api/auth/login`, `POST /api/auth/refresh`.
- Các route còn lại yêu cầu đăng nhập qua cookie token hoặc bearer token.
- Refresh token lấy từ cookie `refreshToken`.

### Permissions

- `admin`: toàn quyền, bắt buộc cho user/approval/announcement/banner/video/upload.
- `law`: được dùng module learning và dictionary theo route cho phép.
- Các route approval chỉ được mount khi cấu hình `APPROVAL_ENABLED=true`.

### Rate Limit

- Toàn hệ thống: `1000 request / 10 phút` trong production.
- Nhóm auth: `100 request / 10 phút` trong production.

### Runtime Configuration

- `APPROVAL_ENABLED`:
  - `true` (mặc định): bật cơ chế duyệt và mount `/api/approval`.
  - `false`: ghi trực tiếp vào DB chính, không có endpoint approval.
- `APPROVAL_MODULES`:
  - Danh sách module bật duyệt theo dạng CSV.
  - Mặc định trong code: `question, essay, exam, dictionary, topic, lesson, announcement`.
  - `banner`, `video_ad` chỉ vào luồng duyệt khi được thêm vào `APPROVAL_MODULES`.
- `ALLOWED_ORIGINS`:
  - Danh sách origin được phép gọi API qua CORS.
  - Backend bật `credentials: true`, vì vậy frontend cần gửi request kèm cookie khi dùng auth cookie.
- Cron đồng bộ trạng thái lịch:
  - Announcement chạy mỗi `10 giây`.
  - Banner/Video Ads chạy mỗi `1 phút`.
  - Announcement/Banner/Video Ads đều cập nhật `status` theo `startDate/endDate` và ghi marker `autoStartExecutedAt/autoEndExecutedAt`.

## Endpoints (Summary)

Base URL: `http://localhost:4000`

| Module | Base Path |
|---|---|
| System | `/healthz` |
| Auth | `/api/auth` |
| Question | `/api/categories/:category/questions` |
| Essay | `/api/essays` |
| Exam | `/api/categories/:category/exams`, `/api/essay-exams` |
| Topic | `/api/categories/:category/topics` |
| Lesson | `/api/categories/:category/topics/:topicId/lessons` |
| Dictionary | `/api/dictionaries` |
| Announcement | `/api/announcements` |
| Banner | `/api/banners` |
| Video Ads | `/api/video-ads` |
| User | `/api/users` |
| Upload | `/api/upload` |
| Validation | `/api/check-duplicate` |
| Approval | `/api/approval` |

---

## 0. System Module

Base Path: `/healthz`

### 0.1 GET `/healthz` — Kiểm tra trạng thái server

Access: `Public`

**Response `200`**:

```json
{
  "status": "ok",
  "timestamp": "2026-04-22T09:24:31.126Z"
}
```

Cookie được set sau khi login:

- `accessToken` (HTTP-only, mặc định 15 phút).
- `refreshToken` (HTTP-only, mặc định 7 ngày).
- `secure`/`sameSite` thay đổi theo `NODE_ENV` để phù hợp môi trường local/production.

---

## 1. Auth Module

Base Path: `/api/auth`

### 1.1 POST `/login` — Đăng nhập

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
      "isActive": true,
      "createdAt": "2026-04-01T10:00:00.000Z",
      "updatedAt": "2026-04-16T05:44:13.336Z"
    }
  }
}
```

### 1.2 POST `/refresh` — Làm mới access token

Access: `Public` (cần cookie `refreshToken`)

**Response `200`**:

```json
{
  "message": "Token đã được làm mới.",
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

### 1.3 GET `/me` — Lấy user hiện tại

Access: `Authenticated`

**Response `200`**:

```json
{
  "id": "6806f9e2d80b0a1f3d2cb4c1",
  "username": "admin",
  "displayName": "Admin Boss",
  "roles": ["admin"],
  "isActive": true,
  "createdAt": "2026-04-01T10:00:00.000Z",
  "updatedAt": "2026-04-16T05:44:13.336Z"
}
```

### 1.4 POST `/logout` — Đăng xuất phiên hiện tại

Access: `Public` (controller cho phép gọi ngay cả khi access token đã hết hạn)

**Response `200`**:

```json
{
  "message": "Đã đăng xuất thành công."
}
```

### 1.5 POST `/logout-all` — Đăng xuất tất cả thiết bị

Access: `Authenticated`

**Response `200`**:

```json
{
  "message": "Đã đăng xuất khỏi tất cả thiết bị."
}
```

---

## 2. Question Module (Multiple Choice)

Base Path: `/api/categories/:category/questions`

`category`: `CO_SO | CHUYEN_MON`

### 2.1 GET `/api/questions/import/template` — Tải file import mẫu

Access: `admin`, `law`

Response: file `.xlsx` (binary).

### 2.2 GET `/api/questions/export` — Export toàn bộ ngân hàng câu hỏi

Access: `admin`

Response: file `.xlsx` (binary).

Ghi chú cấu trúc file export:

- Bổ sung cột `Status` ở cuối mỗi dòng dữ liệu.
- Workbook được tách theo nhiều nhóm sheet để tiện rà soát:
  - Sheet theo `category` (ví dụ: `CO_SO`, `CHUYEN_MON`).
  - Sheet theo `chuyên đề` (định dạng `TOPIC_<so_chuyen_de>`).
  - Sheet theo `status` (định dạng `STATUS_ACTIVE`, `STATUS_INACTIVE`, `STATUS_OUTDATE`).

### 2.3 GET `/` — Danh sách câu hỏi

Access: `admin`, `law`

**Response `200`**:

```json
{
  "data": [
    {
      "id": "68073f56d80b0a1f3d2cb5a2",
      "content": "Luật Đất đai 2024 có hiệu lực từ thời điểm nào?",
      "category": "CO_SO",
      "options": [
        { "key": "A", "text": "01/01/2024", "isCorrect": false },
        { "key": "B", "text": "01/08/2024", "isCorrect": true }
      ],
      "status": "active",
      "isLawUpdating": false,
      "isPriority": true,
      "usedInExams": ["Đề Cơ Sở Số 56"]
    }
  ]
}
```

### 2.4 GET `/:questionId` — Chi tiết câu hỏi

Access: `admin`, `law`

**Response `200`**:

```json
{
  "data": {
    "id": "68073f56d80b0a1f3d2cb5a2",
    "content": "Luật Đất đai 2024 có hiệu lực từ thời điểm nào?",
    "category": "CO_SO",
    "options": [
      { "key": "A", "text": "01/01/2024", "isCorrect": false },
      { "key": "B", "text": "01/08/2024", "isCorrect": true }
    ],
    "status": "active",
    "isLawUpdating": false,
    "isPriority": true,
    "explanation": "Theo điều khoản hiệu lực của luật.",
    "usedInExams": []
  }
}
```

### 2.5 POST `/` — Tạo câu hỏi

Access: `admin`, `law`

**Request Body**:

```json
{
  "content": "Luật Đất đai 2024 có hiệu lực từ thời điểm nào?",
  "options": [
    { "label": "A", "text": "01/01/2024", "isCorrect": false },
    { "label": "B", "text": "01/08/2024", "isCorrect": true }
  ],
  "topicNumber": 5,
  "status": "active",
  "isLawUpdating": false,
  "isPriority": true,
  "annotations": [],
  "explanation": "Theo điều khoản hiệu lực của luật.",
  "youtubeUrl": ""
}
```

Ghi chú xử lý:

- Backend luôn chuẩn hóa payload trước khi lưu hoặc stage duyệt (`content`, `options`, `explanation`, `topicNumber`).
- Khi kiểm tra trùng theo `nội dung + tập đáp án`, backend bỏ qua câu hỏi có `status=inactive`.
- `topicNumber` là bắt buộc, chỉ nhận số nguyên trong `1..14`.
- Ràng buộc chuyên đề theo danh mục:
  - `CO_SO` chỉ nhận `topicNumber` từ `1..12`.
  - `CHUYEN_MON` chỉ nhận `topicNumber` từ `13..14`.
- Backend tự quét thuật ngữ từ `Dictionary(autoAnnotateEnabled=true)` trên `content`, `options[].text`, `explanation`.
- Annotation thủ công trong `annotations[]` được ưu tiên giữ nguyên; annotation tự động sẽ bỏ qua vùng đã có annotation bị chồng lấp.
- `annotations[].term` không giới hạn độ dài; backend chỉ yêu cầu giá trị còn nội dung sau `trim`.
- Khi bật approval, payload đẩy vào request duyệt đã là payload chuẩn hóa giống luồng lưu trực tiếp.

**Response `201`** (approval tắt):

```json
{
  "message": "Tạo câu hỏi thành công",
  "data": {
    "id": "68073f56d80b0a1f3d2cb5a2",
    "content": "Luật Đất đai 2024 có hiệu lực từ thời điểm nào?",
    "category": "CO_SO"
  }
}
```

**Response `202`** (approval bật):

```json
{
  "message": "Đã gửi yêu cầu tạo câu hỏi, chờ admin duyệt.",
  "data": {
    "requestId": "8e9f29cf-e3b2-4f8a-bf9b-c353b6ce5a7d",
    "module": "question",
    "operation": "CREATE",
    "status": "PENDING"
  }
}
```

### 2.6 PUT `/:questionId` — Cập nhật câu hỏi

Access: `admin`, `law`

Request Body: giống `POST /`.

Ghi chú xử lý:

- Backend chỉ cho phép lưu khi có thay đổi nghiệp vụ thực tế (`content`, `options`, `explanation`, `youtubeUrl`, `topicNumber`, `status`, `isLawUpdating`, `isPriority`, `annotations`, `category`).
- Khi kiểm tra trùng theo `nội dung + tập đáp án`, backend bỏ qua câu hỏi có `status=inactive`.
- `topicNumber` vẫn bắt buộc khi cập nhật và phải đúng ràng buộc chuyên đề theo danh mục:
  - `CO_SO` chỉ nhận `1..12`.
  - `CHUYEN_MON` chỉ nhận `13..14`.
- Không tính thay đổi metadata hệ thống (`lastEditedBy`, `updatedAt`) là thay đổi nghiệp vụ.
- Nếu không có thay đổi nghiệp vụ, API trả `409` và khi bật approval sẽ không tạo request duyệt rỗng.

**Response `200`** (approval tắt):

```json
{
  "message": "Cập nhật câu hỏi thành công",
  "data": {
    "id": "68073f56d80b0a1f3d2cb5a2"
  }
}
```

**Response `202`** (approval bật): cùng shape với tạo mới.

**Response `409`**:

```json
{
  "message": "Không phát hiện thay đổi nội dung câu hỏi. Vui lòng chỉnh sửa trước khi lưu."
}
```

### 2.7 DELETE `/:questionId` — Xóa câu hỏi

Access: `admin`, `law`

Ghi chú xử lý:

- Backend kiểm tra ràng buộc sử dụng trước khi xóa.
- Nếu câu hỏi đang xuất hiện trong ít nhất một bộ đề, API trả `409`.

**Response `204`** (approval tắt): không có body.

**Response `202`** (approval bật): cùng shape approval request.

**Response `409`**:

```json
{
  "message": "Câu hỏi đang được sử dụng trong bộ đề, không thể xóa."
}
```

### 2.8 POST `/check-existence` — Kiểm tra tồn tại theo danh sách nội dung

Access: `admin`, `law`

**Request Body**:

```json
{
  "contents": [
    "Nội dung câu hỏi 1",
    "Nội dung câu hỏi 2"
  ]
}
```

**Response `200`**:

```json
{
  "found": [],
  "missing": ["Nội dung câu hỏi 2"]
}
```

### 2.8.1 GET `/:questionId/exam-histories/usage` — Kiểm tra câu hỏi có trong examhistories

Access: `admin`, `law`

Mục đích:

- Kiểm tra nhanh để bật/tắt nút đồng bộ snapshot trên giao diện chỉnh sửa câu hỏi.
- Hỗ trợ dữ liệu cũ/mới khi `answers.questionId` có thể lưu dưới dạng `string` hoặc `ObjectId`.

**Response `200`**:

```json
{
  "message": "Lấy thông tin sử dụng trong lịch sử thi thành công.",
  "data": {
    "questionId": "69f6120e93631d76dc597e73",
    "hasExamHistories": true,
    "historyDocCount": 24,
    "answerRefCount": 97,
    "outdatedAnswers": 18,
    "outdatedHistoryDocs": 12,
    "canSyncExamHistories": true
  }
}
```

### 2.8.2 POST `/:questionId/exam-histories/sync` — Đồng bộ snapshot câu hỏi vào examhistories

Access: `admin`, `law`

Mục đích:

- Cập nhật dữ liệu hiển thị trong `answers.questionSnapshot` của `examhistories` theo phiên bản câu hỏi hiện tại.
- Không can thiệp dữ liệu kết quả làm bài như `chosenOption`, `isCorrect`, `score`.

**Request Body**:

```json
{
  "async": true
}
```

Khi bật approval cho module question:

- API trả `202` ngay sau khi tạo request duyệt (không chạy job sync trực tiếp).
- Dữ liệu request có `payload.action=sync_exam_history_snapshot`.
- Đồng bộ thực tế chỉ chạy khi request được duyệt và áp dụng lên production.
- Cờ `async` trong body không còn tác dụng ở chế độ này (luồng xử lý nền do approval quản lý).
- Nếu không còn bản ghi lệch snapshot (`outdatedAnswers=0`), API trả `409` và không tạo request duyệt rỗng.

**Response `202`** (approval):

```json
{
  "message": "Đã gửi yêu cầu đồng bộ lịch sử thi, chờ admin duyệt.",
  "data": {
    "module": "question",
    "operation": "update",
    "status": "PENDING",
    "payload": {
      "action": "sync_exam_history_snapshot",
      "questionId": "69f6120e93631d76dc597e73",
      "category": "CO_SO"
    }
  }
}
```

**Response `202`** (khuyến nghị):

```json
{
  "message": "Đã nhận yêu cầu đồng bộ lịch sử thi. Hệ thống đang xử lý nền.",
  "data": {
    "mode": "async",
    "jobId": "0f98a03d-8d14-4f18-b334-77f6f72217f2",
    "module": "question",
    "action": "sync_exam_history_snapshot",
    "status": "pending"
  }
}
```

Khi `status=completed`, `result` có cấu trúc:

```json
{
  "questionId": "69f6120e93631d76dc597e73",
  "hasExamHistories": true,
  "matchedHistoryDocs": 24,
  "matchedAnswers": 97,
  "updatedHistoryDocs": 18,
  "updatedAnswers": 63,
  "skippedAnswers": 34
}
```

**Response `409`**:

```json
{
  "message": "Dữ liệu lịch sử thi đã đồng bộ với câu hỏi hiện tại, không cần cập nhật lại."
}
```

### 2.9 POST `/import` — Quét file import

Access: `admin`, `law`

Content-Type: `multipart/form-data`

- `file`: bắt buộc
- `sheetName`: tùy chọn
- Giới hạn file: tối đa `20MB`.
- Định dạng hỗ trợ: `.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.csv`, `.tsv`, `.ods`.
- Cột bắt buộc (tên cột có thể khác dấu/hoa-thường, hệ thống tự nhận diện alias):
  - `Câu Hỏi`
  - `Đáp án`
  - `Đáp án đúng`
  - `Chuyên đề`
  - `Import`
- Cột tùy chọn:
  - `Giải thích`
  - `Sửa đổi` (`Yes/No`)
  - `Ưu tiên` (`Yes/No`)
  - `Status` (`active | inactive | outDate`)
- Quy tắc dòng:
  - Dòng ẩn trong Excel được bỏ qua.
  - `Import = No` sẽ bỏ qua.
  - `Đáp án` phải theo định dạng `A. ...`, `B. ...` (tối thiểu 2 phương án).
  - `Chuyên đề` là cột bắt buộc, phải là số nguyên trong `1..14`.
  - Import theo danh mục `CO_SO` chỉ nhận chuyên đề `1..12`.
  - Import theo danh mục `CHUYEN_MON` chỉ nhận chuyên đề `13..14`.
  - Cột `Status` là tùy chọn:
    - Nếu không có cột `Status`, hệ thống không lấy trạng thái từ file import.
    - Nếu có cột `Status` nhưng để trống, hệ thống mặc định `inactive`.
    - Nếu có giá trị, chỉ nhận `active | inactive | outDate`.
- Preview lưu thêm snapshot từ điển auto-annotate trong phiên import để bước confirm dùng lại cùng dữ liệu quét.
- Cảnh báo trùng nội dung (khác bộ đáp án) ở preview được tách theo nguồn:
  - Trùng với dữ liệu đang hiệu lực trong hệ thống.
  - Trùng với dòng khác ngay trong file import.

**Response `200`**:

```json
{
  "message": "Quét file import thành công",
  "data": {
    "previewId": "a7f1c0d8-71f7-4ef3-91b9-74b8f71c5e6e",
    "expiresAt": 1760000000000,
    "category": "CO_SO",
    "selectedSheet": "Cơ Sở",
    "availableSheets": ["Cơ Sở", "Chuyên Môn"],
    "summary": {
      "total": 296,
      "valid": 74,
      "savable": 74,
      "warnings": 71,
      "errors": 2,
      "skipped": 220
    },
    "results": []
  }
}
```

### 2.10 POST `/import/confirm` — Xác nhận lưu import

Access: `admin`, `law`

**Request Body**:

```json
{
  "previewId": "a7f1c0d8-71f7-4ef3-91b9-74b8f71c5e6e",
  "async": false
}
```

**Response `200`** (approval tắt):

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
      "errors": 2,
      "skipped": 221
    },
    "selectedSheet": "Cơ Sở",
    "sourceFileName": "data.xlsx",
    "results": []
  }
}
```

**Response `200`** (approval bật, chạy đồng bộ):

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
      "errors": 2,
      "skipped": 221
    },
    "batch": {
      "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
      "module": "question",
      "batchType": "IMPORT_QUESTION",
      "status": "PENDING_ALL"
    }
  }
}
```

**Response `202`** (chạy nền):

```json
{
  "message": "Đã nhận yêu cầu xác nhận import. Hệ thống đang xử lý nền.",
  "data": {
    "mode": "async",
    "jobId": "b7f7b3b8-2d46-4d96-b88d-9ea64d9a6d7b",
    "category": "CO_SO",
    "previewId": "a7f1c0d8-71f7-4ef3-91b9-74b8f71c5e6e",
    "status": "pending"
  }
}
```

Ghi chú xử lý confirm:

- Nếu trùng theo `nội dung + tập đáp án`, hệ thống đi nhánh `update` thay vì `create`.
- Bản ghi trùng có `status=inactive` sẽ bị bỏ qua khi phân loại `create/update`.
- Cột `Giải thích`:
  - Để trống: không ghi đè dữ liệu hiện có khi cập nhật.
  - Có giá trị: cập nhật trường `explanation`.
- Cột `Sửa đổi` / `Ưu tiên`:
  - Nhập `Yes/No`: cập nhật trường tương ứng.
  - Để trống: không ghi đè khi cập nhật bản ghi cũ.
  - Với bản ghi tạo mới, giá trị trống mặc định lưu `false`.
- Auto annotation:
  - Luồng `direct`: mỗi lần confirm dùng một snapshot từ điển thống nhất cho toàn bộ queue.
  - Luồng `approval_queue`: ưu tiên snapshot đã lưu ở preview; nếu snapshot không còn dữ liệu mới fallback quét danh sách hiện tại.
  - Payload stage duyệt được chuẩn hóa giống create/update thủ công trước khi tạo change request.

### 2.11 GET `/import/confirm/jobs/:jobId` — Trạng thái job import confirm

Access: `admin`, `law`

**Response `200`**:

```json
{
  "message": "Lấy trạng thái xác nhận import thành công.",
  "data": {
    "jobId": "b7f7b3b8-2d46-4d96-b88d-9ea64d9a6d7b",
    "status": "completed",
    "result": {
      "summary": {
        "total": 296,
        "imported": 73
      }
    }
  }
}
```

### 2.12 POST `/api/questions/topic-number/bulk-update` — Cập nhật nhanh chuyên đề

Access: `admin`, `law`

Response:
- `200` (xử lý trực tiếp / sync)
- `202` (xử lý nền khi `async=true`)

**Request Body**:

```json
{
  "questionIds": [
    "68073f56d80b0a1f3d2cb5a2",
    "68073f56d80b0a1f3d2cb5a3"
  ],
  "topicNumber": 6,
  "async": true
}
```

Ghi chú xử lý:

- Chỉ áp dụng cho câu hỏi trắc nghiệm (`Question`).
- Hệ thống tự loại trùng `questionIds`, giữ thứ tự theo danh sách gửi lên.
- `questionIds` không giới hạn tối đa.
- Khi cập nhật, từng câu hỏi vẫn bị kiểm tra ràng buộc chuyên đề theo danh mục:
  - Câu thuộc `CO_SO` chỉ được gán `topicNumber` từ `1..12`.
  - Câu thuộc `CHUYEN_MON` chỉ được gán `topicNumber` từ `13..14`.
- Nếu `topicNumber` mới trùng với chuyên đề hiện tại của câu hỏi thì trả `status=skipped`.
- Nếu gửi `async=true`:
  - API trả `202` kèm `jobId` để frontend polling.
  - Theo dõi tiến trình qua `GET /api/questions/bulk-actions/jobs/:jobId` đến khi `status=completed|failed`.
- Nếu bật approval:
  - Hệ thống tạo **một request duyệt nhóm** (`module=question`, `operation=UPDATE`).
  - Payload request chứa `action=bulk_update_topic_number`, `topicNumber`, `updates[]` và `totalTargets`.
  - `targetId` của request nhóm được tạo theo tập `questionId` thực tế (không dùng marker tĩnh) để tránh bị chặn chéo giữa các đợt bulk khác nhau.
  - Request nhóm không bắt buộc `category` ở cấp root; `category` được lấy theo từng phần tử trong `updates[]`.
  - Các câu hợp lệ trong phiên xử lý được gom chung vào một request để duyệt một lần.
- Nếu tắt approval:
  - Cập nhật trực tiếp bằng cùng luồng normalize như cập nhật thủ công.

**Response `200`**:

```json
{
  "message": "Đã gửi yêu cầu duyệt nhóm cập nhật chuyên đề cho các câu hỏi hợp lệ.",
  "data": {
    "summary": {
      "total": 2,
      "updated": 0,
      "queued": 1,
      "skipped": 1,
      "failed": 0,
      "requestCount": 1,
      "targetTopicNumber": 6
    },
    "approvalRequest": {
      "requestId": "9f585b7d-4132-49d8-a3f9-c31e36570d4a",
      "status": "PENDING",
      "targetId": "BULK_TOPIC_UPDATE:topic_6:120:68073f56d80b0a1f3d2cb5a2:68073f56d80b0a1f3d2cb8ff"
    },
    "results": [
      {
        "questionId": "68073f56d80b0a1f3d2cb5a2",
        "status": "queued",
        "category": "CO_SO",
        "requestId": "9f585b7d-4132-49d8-a3f9-c31e36570d4a",
        "message": "Đã đưa vào request duyệt nhóm cập nhật chuyên đề."
      },
      {
        "questionId": "68073f56d80b0a1f3d2cb5a3",
        "status": "skipped",
        "message": "Câu hỏi đã ở đúng chuyên đề, không cần cập nhật."
      }
    ]
  }
}
```

### 2.13 POST `/api/questions/status/bulk-update` — Cập nhật nhanh trạng thái

Access: `admin`, `law`

Response:
- `200` (xử lý trực tiếp / sync)
- `202` (xử lý nền khi `async=true`)

**Request Body**:

```json
{
  "questionIds": [
    "68073f56d80b0a1f3d2cb5a2",
    "68073f56d80b0a1f3d2cb5a3"
  ],
  "status": "inactive",
  "async": true
}
```

Ghi chú xử lý:

- Chỉ áp dụng cho câu hỏi trắc nghiệm (`Question`).
- Hệ thống tự loại trùng `questionIds`, giữ thứ tự theo danh sách gửi lên.
- `questionIds` không giới hạn tối đa.
- Giá trị `status` hợp lệ: `active`, `inactive`, `outDate`.
- Nếu trạng thái mới trùng với trạng thái hiện tại của câu hỏi thì trả `status=skipped`.
- Nếu gửi `async=true`:
  - API trả `202` kèm `jobId` để frontend polling.
  - Theo dõi tiến trình qua `GET /api/questions/bulk-actions/jobs/:jobId` đến khi `status=completed|failed`.
- Nếu bật approval:
  - Hệ thống tạo **một request duyệt nhóm** (`module=question`, `operation=UPDATE`).
  - Payload request chứa `action=bulk_update_status`, `status`, `updates[]` và `totalTargets`.
  - `targetId` của request nhóm được tạo theo tập `questionId` thực tế (kèm scope trạng thái) để tránh bị chặn chéo giữa các đợt bulk khác nhau.
  - Request nhóm không bắt buộc `category` ở cấp root; `category` được lấy theo từng phần tử trong `updates[]`.
  - Các câu hợp lệ trong phiên xử lý được gom chung vào một request để duyệt một lần.
- Nếu tắt approval:
  - Cập nhật trực tiếp bằng cùng luồng normalize như cập nhật thủ công.

**Response `200`**:

```json
{
  "message": "Đã gửi yêu cầu duyệt nhóm cập nhật trạng thái cho các câu hỏi hợp lệ.",
  "data": {
    "summary": {
      "total": 2,
      "updated": 0,
      "queued": 1,
      "skipped": 1,
      "failed": 0,
      "requestCount": 1,
      "targetStatus": "inactive"
    },
    "approvalRequest": {
      "requestId": "3b564f0a-ff7e-468f-8f62-9445f3d634bf",
      "status": "PENDING",
      "targetId": "BULK_STATUS_UPDATE:inactive:85:68073f56d80b0a1f3d2cb5a2:68073f56d80b0a1f3d2cb9a0"
    },
    "results": [
      {
        "questionId": "68073f56d80b0a1f3d2cb5a2",
        "status": "queued",
        "category": "CO_SO",
        "requestId": "3b564f0a-ff7e-468f-8f62-9445f3d634bf",
        "message": "Đã đưa vào request duyệt nhóm cập nhật trạng thái."
      },
      {
        "questionId": "68073f56d80b0a1f3d2cb5a3",
        "status": "skipped",
        "message": "Câu hỏi đã ở đúng trạng thái, không cần cập nhật."
      }
    ]
  }
}
```

### 2.14 POST `/api/questions/bulk-delete` — Xóa nhanh theo danh sách câu hỏi

Access: `admin`, `law`

Response:
- `200` (xử lý trực tiếp / sync)
- `202` (xử lý nền khi `async=true`)

**Request Body**:

```json
{
  "topicNumber": 4,
  "questionIds": [
    "68073f56d80b0a1f3d2cb5a2",
    "68073f56d80b0a1f3d2cb5a3"
  ],
  "async": true
}
```

Ghi chú xử lý:

- Chỉ áp dụng cho câu hỏi trắc nghiệm (`Question`).
- Hệ thống tự loại trùng `questionIds`, giữ thứ tự theo danh sách gửi lên.
- `questionIds` không giới hạn tối đa.
- Nếu gửi `topicNumber` hợp lệ (`1..14`), backend lưu metadata này vào payload request để danh sách duyệt hiển thị rõ đang xóa nhanh theo chuyên đề nào.
- Câu hỏi đang được sử dụng trong bộ đề sẽ bị chặn xóa (giống hành vi xóa thủ công).
- Nếu gửi `async=true`:
  - API trả `202` kèm `jobId` để frontend polling.
  - Theo dõi tiến trình qua `GET /api/questions/bulk-actions/jobs/:jobId` đến khi `status=completed|failed`.
- Khi bật approval:
  - Hệ thống tạo **một request duyệt nhóm** (`module=question`, `operation=DELETE`).
  - Payload request chứa `action=bulk_delete_question`, `topicNumber` (nếu có), `deletes[]`, `totalTargets`.
  - `targetId` của request nhóm được tạo theo tập `questionId` thực tế (kèm scope chuyên đề) để tránh request xóa khác chuyên đề bị chặn chéo.
  - Mỗi phần tử trong `deletes[]` lưu `questionId`, `category`, `contentFingerprint` để fallback map khi id test/prod lệch nhau.
  - Khi duyệt áp dụng trên production, backend chỉ fallback map theo fingerprint nếu map ra **duy nhất 1 câu hỏi**.
  - Nếu `topicNumber` có truyền lên, backend kiểm tra lại chuyên đề hiện tại của câu hỏi trên production trước khi xóa.
  - Khi kiểm tra phụ thuộc, request bulk question chỉ chặn nhau nếu giao nhau theo `questionId`.
- Khi tắt approval:
  - Xóa trực tiếp các câu hợp lệ trên server hiện tại.

**Response `200`**:

```json
{
  "message": "Đã gửi yêu cầu duyệt nhóm xóa cho các câu hỏi hợp lệ.",
  "data": {
    "summary": {
      "total": 2,
      "deleted": 0,
      "queued": 2,
      "failed": 0,
      "requestCount": 1
    },
    "approvalRequest": {
      "requestId": "587ce0bc-52cf-4ffa-847c-4f4acd2538f9",
      "status": "PENDING",
      "targetId": "BULK_QUESTION_DELETE:topic_4:23:68073f56d80b0a1f3d2cb5a2:68073f56d80b0a1f3d2cbc10"
    },
    "results": [
      {
        "questionId": "68073f56d80b0a1f3d2cb5a2",
        "status": "queued",
        "category": "CO_SO",
        "requestId": "587ce0bc-52cf-4ffa-847c-4f4acd2538f9",
        "message": "Đã đưa vào request duyệt nhóm xóa câu hỏi."
      },
      {
        "questionId": "68073f56d80b0a1f3d2cb5a3",
        "status": "queued",
        "category": "CO_SO",
        "requestId": "587ce0bc-52cf-4ffa-847c-4f4acd2538f9",
        "message": "Đã đưa vào request duyệt nhóm xóa câu hỏi."
      }
    ]
  }
}
```

### 2.14.1 GET `/api/questions/bulk-actions/jobs/:jobId` — Lấy trạng thái job bulk question

Access: `admin`, `law`

**Response `200`**:

```json
{
  "message": "Lấy trạng thái job xử lý bulk câu hỏi thành công.",
  "data": {
    "jobId": "6f89bc89-e188-45fa-82f6-0f9d93ef3f43",
    "module": "question",
    "action": "bulk_update_status",
    "status": "completed",
    "result": {
      "summary": {
        "total": 1200,
        "updated": 1180,
        "queued": 0,
        "skipped": 20,
        "failed": 0
      }
    },
    "error": null
  }
}
```

### 2.15 GET `/:questionId/usage` — Kiểm tra câu hỏi đang dùng

Access: `admin`, `law`

**Response `200`**:

```json
{
  "data": {
    "isUsed": true,
    "exams": ["Đề Cơ Sở Số 56"]
  }
}
```

---

## 3. Essay Module

Base Path: `/api/essays`

### 3.1 GET `/` — Danh sách câu hỏi tự luận

Access: `admin`, `law`

Query: `category` (tùy chọn).

**Response `200`**:

```json
{
  "data": [
    {
      "id": "6808f2f5d80b0a1f3d2cb9e1",
      "category": "CO_SO",
      "content": "Trình bày các nguyên tắc định giá đất theo Luật Đất đai 2024."
    }
  ]
}
```

### 3.2 GET `/:id` — Chi tiết câu hỏi tự luận

Access: `admin`, `law`

Response `200`: `{"data": {...}}`

### 3.3 POST `/` — Tạo câu hỏi tự luận

Access: `admin`, `law`

**Request Body**:

```json
{
  "content": "Trình bày các nguyên tắc định giá đất theo Luật Đất đai 2024.",
  "category": "CO_SO",
  "topicNumber": 5,
  "keywords": ["định giá đất", "nguyên tắc"],
  "isLawUpdating": false,
  "isPriority": true,
  "isVerified": false,
  "annotations": []
}
```

Ghi chú xử lý:

- `annotations[].term` không giới hạn độ dài; backend chỉ yêu cầu giá trị còn nội dung sau `trim`.

**Response `201`** (approval tắt):

```json
{
  "message": "Tạo câu hỏi tự luận thành công",
  "data": {
    "id": "6808f2f5d80b0a1f3d2cb9e1"
  }
}
```

**Response `202`** (approval bật): `{"message":"...","data":{request...}}`

### 3.4 PUT `/:id` — Cập nhật câu hỏi tự luận

Access: `admin`, `law`

Response:
- `200` (approval tắt): `{"message":"Cập nhật câu hỏi tự luận thành công","data":{...}}`
- `202` (approval bật): tạo request duyệt.

### 3.5 GET `/:id/usage` — Kiểm tra đang dùng trong đề tự luận

Access: `admin`, `law`

Query: `category` (tùy chọn).

Response `200`: `{"data":{"isUsed":true,"exams":[...]}}`

### 3.6 DELETE `/:id` — Xóa câu hỏi tự luận

Access: `admin`, `law`

Response:
- `200` (approval tắt):

```json
{
  "message": "Đã xóa câu hỏi tự luận thành công."
}
```

- `202` (approval bật): tạo request duyệt.

---

## 4. Exam Module

Base Paths:

- `/api/categories/:category/exams` (trắc nghiệm)
- `/api/essay-exams` (tự luận)

### 4.1 GET `/api/check-duplicate` — Kiểm tra trùng tên đề

Access: `admin`, `law`

Query:

- `name` (bắt buộc)
- `contextId` (bắt buộc)
- `type` (tùy chọn)
- `excludeId` (tùy chọn)

Response `200`: `{"exists": true|false}`

### 4.2 GET `/api/categories/:category/exams` — Danh sách đề trắc nghiệm

Access: `admin`, `law`

Response `200`: `{"data":[...]}`

### 4.3 GET `/api/categories/:category/exams/random-questions` — Random câu hỏi theo công thức chuyên đề

Access: `admin`, `law`

Ghi chú:

- Chỉ random từ tập câu hỏi trắc nghiệm đang `active` trong đúng danh mục.
- Áp dụng công thức theo danh mục:
  - `CO_SO`: `40` câu = `12` câu bắt buộc (chuyên đề `1..12`) + `14` câu từ chuyên đề `1..3` + `14` câu từ chuyên đề `1..12`.
  - `CHUYEN_MON`: `40` câu = `20` câu chuyên đề `13` + `20` câu chuyên đề `14`.
- Nếu không đủ dữ liệu active hoặc dữ liệu trùng nội dung làm thiếu chỉ tiêu chuyên đề, API trả `400`.
- Khi lỗi `400`, message có thêm phần `Chi tiết` theo từng chuyên đề: tổng câu active và số câu khả dụng không trùng nội dung để hỗ trợ kiểm tra dữ liệu.

Response `200`: `{"data": {...}}`

### 4.4 GET `/api/categories/:category/exams/:examId` — Chi tiết đề trắc nghiệm

Access: `admin`, `law`

Response `200`: `{"data": {...}}`

### 4.5 POST `/api/categories/:category/exams` — Tạo đề trắc nghiệm

Access: `admin`, `law`

**Request Body**:

```json
{
  "name": "Đề Cơ Sở Số 56",
  "time": 7200,
  "category": "CO_SO",
  "status": "active",
  "questions": [
    { "order": 1, "questionId": "69b6dc7292280ad8885c3768" },
    { "order": 2, "questionId": "69b6e40d333ac7cb5a0b2a2a" }
  ]
}
```

Ràng buộc nghiệp vụ:

- `time` là số phút hợp lệ trong khoảng `1..10080`.
- Danh sách `questions` không được trùng `questionId`, tối đa `50` phần tử.
- Đề trắc nghiệm `CO_SO` phải đúng `40` câu.
- Đề trắc nghiệm `CHUYEN_MON` phải đúng `40` câu.
- Chỉ cho phép câu hỏi trắc nghiệm có `status=active`; câu `inactive/outDate` sẽ bị từ chối.
- Từng câu hỏi trong bộ đề phải đúng ràng buộc chuyên đề theo danh mục:
  - Đề `CO_SO` chỉ chấp nhận câu có `topicNumber` từ `1..12`.
  - Đề `CHUYEN_MON` chỉ chấp nhận câu có `topicNumber` từ `13..14`.
- Bộ đề trắc nghiệm còn phải thỏa công thức phân bổ chuyên đề:
  - `CO_SO`: mỗi chuyên đề `1..12` có tối thiểu `1` câu và tổng số câu thuộc nhóm chuyên đề `1..3` phải đạt tối thiểu `17` câu.
  - `CHUYEN_MON`: chuyên đề `13` phải đúng `20` câu và chuyên đề `14` phải đúng `20` câu.
- `status` nếu có nhập chỉ nhận `active | inactive | outDate` (mặc định `active` khi tạo mới).

**Response `201`** (approval tắt):

```json
{
  "message": "Tạo bộ đề trắc nghiệm thành công.",
  "data": {
    "id": "69e07f50086e0e722b333fab",
    "name": "Đề Cơ Sở Số 56",
    "category": "CO_SO",
    "type": "multiple-choice",
    "time": 7200,
    "status": "active"
  }
}
```

**Response `202`** (approval bật):

```json
{
  "message": "Đã tạo bộ đề trên server test và gửi request duyệt đồng bộ production.",
  "data": { "id": "69e07f50086e0e722b333fab" },
  "approvalRequest": {
    "requestId": "9568b641-a8ab-4541-8c2c-5dba54ecf4b2",
    "module": "exam",
    "operation": "CREATE",
    "status": "PENDING"
  }
}
```

### 4.6 PUT `/api/categories/:category/exams/:examId` — Cập nhật đề trắc nghiệm

Access: `admin`, `law`

Ghi chú:

- Trường `status` nếu có nhập chỉ nhận `active | inactive | outDate`.
- Chỉ cho phép câu hỏi trắc nghiệm có `status=active`; câu `inactive/outDate` sẽ bị từ chối.
- Khi cập nhật danh sách câu hỏi, backend kiểm tra lại ràng buộc chuyên đề theo danh mục bộ đề:
  - Bộ đề `CO_SO` chỉ nhận câu có `topicNumber` từ `1..12`.
  - Bộ đề `CHUYEN_MON` chỉ nhận câu có `topicNumber` từ `13..14`.
- Đồng thời áp dụng công thức phân bổ chuyên đề giống luồng tạo mới:
  - `CO_SO`: mỗi chuyên đề `1..12` tối thiểu `1` câu và tổng nhóm chuyên đề `1..3` tối thiểu `17` câu.
  - `CHUYEN_MON`: chuyên đề `13` đúng `20` câu, chuyên đề `14` đúng `20` câu.

Response:
- `200` (approval tắt): `{"message":"Cập nhật bộ đề trắc nghiệm thành công.","data":{...}}`
- `202` (approval bật): `{message,data,approvalRequest}`
### 4.7 DELETE `/api/categories/:category/exams/:examId` — Xóa đề trắc nghiệm

Access: `admin`, `law`

Response:
- `204` (approval tắt): không body
- `202` (approval bật): `{message,data,approvalRequest}`

### 4.8 GET `/api/essay-exams` — Danh sách đề tự luận

Access: `admin`, `law`

Query: `category` (tùy chọn)

Response `200`: `{"data":[...]}`

### 4.9 GET `/api/essay-exams/:category/:examId` — Chi tiết đề tự luận

Access: `admin`, `law`

Response `200`: `{"data": {...}}`

### 4.10 POST `/api/essay-exams` — Tạo đề tự luận

Access: `admin`, `law`

Request Body: cùng schema exam (`name`, `time`, `category`, `questions[]`, `status`).

Response:
- `201` (approval tắt): `{"message":"Tạo bộ đề tự luận thành công.","data":{...}}`
- `202` (approval bật): `{message,data,approvalRequest}`

### 4.11 PUT `/api/essay-exams/:category/:examId` — Cập nhật đề tự luận

Access: `admin`, `law`

Response:
- `200` (approval tắt)
- `202` (approval bật)

### 4.12 DELETE `/api/essay-exams/:category/:examId` — Xóa đề tự luận

Access: `admin`, `law`

Response:
- `204` (approval tắt)
- `202` (approval bật)

### 4.13 POST `/api/exams/status/bulk-update` — Cập nhật nhanh trạng thái bộ đề

Access: `admin`, `law`

Response:
- `200` (xử lý trực tiếp / sync)
- `202` (xử lý nền khi `async=true`)

**Request Body**:

```json
{
  "examIds": [
    "69e07f50086e0e722b333fab",
    "69e0802a086e0e722b333fc1"
  ],
  "status": "inactive",
  "async": true
}
```

Ràng buộc nghiệp vụ:

- `examIds` bắt buộc, tối thiểu `1`, không giới hạn tối đa.
- `status` chỉ nhận: `active`, `inactive`, `outDate`.
- Nếu trạng thái mới trùng trạng thái hiện tại thì trả kết quả `status=skipped`.
- Nếu gửi `async=true`:
  - API trả `202` kèm `jobId` để frontend polling.
  - Theo dõi tiến trình qua `GET /api/exams/bulk-actions/jobs/:jobId` đến khi `status=completed|failed`.
- Khi bật approval:
  - Backend gom các bộ đề hợp lệ thành một request nhóm.
  - Payload request duyệt dùng `action=bulk_update_exam_status`, `status`, `updates[]`, `totalTargets`.
  - Dùng marker `targetId=BULK_EXAM_STATUS_UPDATE` để hiển thị và rollback nhất quán.

**Response `200`** (approval tắt):

```json
{
  "message": "Đã xử lý cập nhật trạng thái bộ đề hàng loạt.",
  "data": {
    "summary": {
      "total": 2,
      "updated": 2,
      "queued": 0,
      "skipped": 0,
      "failed": 0,
      "requestCount": 0,
      "targetStatus": "inactive"
    },
    "results": [
      {
        "examId": "69e07f50086e0e722b333fab",
        "status": "updated",
        "message": "Đã cập nhật trạng thái bộ đề thành công."
      }
    ],
    "approvalRequest": null
  }
}
```

**Response `200`** (approval bật):

```json
{
  "message": "Đã gửi yêu cầu duyệt nhóm cập nhật trạng thái cho các bộ đề hợp lệ.",
  "data": {
    "summary": {
      "total": 2,
      "updated": 0,
      "queued": 2,
      "skipped": 0,
      "failed": 0,
      "requestCount": 1,
      "targetStatus": "inactive"
    },
    "results": [
      {
        "examId": "69e07f50086e0e722b333fab",
        "status": "queued",
        "requestId": "8f9ab3a2-82a8-4ad8-b330-35f5b74fc1a0"
      }
    ],
    "approvalRequest": {
      "requestId": "8f9ab3a2-82a8-4ad8-b330-35f5b74fc1a0",
      "status": "PENDING",
      "targetId": "BULK_EXAM_STATUS_UPDATE"
    }
  }
}
```

### 4.13.1 GET `/api/exams/bulk-actions/jobs/:jobId` — Lấy trạng thái job bulk exam

Access: `admin`, `law`

**Response `200`**:

```json
{
  "message": "Lấy trạng thái job xử lý bulk bộ đề thành công.",
  "data": {
    "jobId": "2f7406c4-0864-4205-8d70-388f7e0dc5e6",
    "module": "exam",
    "action": "bulk_update_exam_status",
    "status": "running",
    "result": null,
    "error": null
  }
}
```

---

## 5. Topic Module

Base Path: `/api/categories/:category/topics`

### 5.1 GET `/` — Danh sách chủ đề

Access: `admin`, `law`

Response `200`: trả về trực tiếp mảng topic.

### 5.2 GET `/check-duplicate` — Kiểm tra trùng tên chủ đề

Access: `admin`, `law`

Query: `name` (bắt buộc), `excludeId` (tùy chọn)

Response `200`: `{"exists": true|false}`

### 5.3 GET `/:topicId` — Chi tiết chủ đề

Access: `admin`, `law`

Response `200`: trả về trực tiếp object topic.

### 5.4 POST `/` — Tạo chủ đề

Access: `admin`, `law`

**Request Body**:

```json
{
  "topicName": "Pháp luật đất đai",
  "description": "Nội dung tổng quan"
}
```

Ràng buộc nghiệp vụ:

- `topicName` được chuẩn hóa khoảng trắng trước khi lưu.
- Tên chủ đề được kiểm tra trùng theo so khớp linh hoạt (không phân biệt hoa/thường, co giãn khoảng trắng).

Response:
- `201` (approval tắt): trả về trực tiếp object topic.
- `202` (approval bật): `{message,data,approvalRequest}`.

### 5.5 PUT `/:topicId` — Cập nhật chủ đề

Access: `admin`, `law`

Request Body: giống tạo mới.

Response:
- `200` (approval tắt): object topic
- `202` (approval bật): `{message,data,approvalRequest}`

### 5.6 DELETE `/:topicId` — Xóa chủ đề

Access: `admin`, `law`

Response:
- `204` (approval tắt)
- `202` (approval bật)

Lưu ý:

- Khi xóa topic, hệ thống xóa cascade toàn bộ lesson thuộc topic để tránh dữ liệu mồ côi.

---

## 6. Lesson Module

Base Path: `/api/categories/:category/topics/:topicId/lessons`

### 6.1 GET `/` — Danh sách bài học

Access: `admin`, `law`

Response `200`: trả về trực tiếp mảng lesson.

### 6.2 GET `/:lessonId` — Chi tiết bài học

Access: `admin`, `law`

Response `200`: trả về trực tiếp object lesson.

### 6.3 POST `/` — Tạo bài học

Access: `admin`, `law`

**Request Body**:

```json
{
  "lessonName": "Bài 1",
  "description": "Mô tả ngắn",
  "content": "Nội dung bài học",
  "imageUrl": "https://example.com/lesson.png",
  "order": 1
}
```

Ràng buộc nghiệp vụ:

- `lessonName` không được trùng trong cùng topic (so khớp linh hoạt).
- Nếu không truyền `order`, hệ thống tự gán theo thứ tự kế tiếp trong topic.

Response:
- `201` (approval tắt): object lesson
- `202` (approval bật): `{message,data,approvalRequest}`

### 6.4 PUT `/:lessonId` — Cập nhật bài học

Access: `admin`, `law`

Response:
- `200` (approval tắt): object lesson
- `202` (approval bật): `{message,data,approvalRequest}`

Ràng buộc nghiệp vụ:

- `order` phải duy nhất trong cùng topic.
- Trường `content` được chuẩn hóa HTML trước khi lưu.

### 6.5 DELETE `/:lessonId` — Xóa bài học

Access: `admin`, `law`

Response:
- `204` (approval tắt)
- `202` (approval bật)

---

## 7. Dictionary Module

Base Path: `/api/dictionaries`

### 7.1 GET `/import/template` — Tải file import mẫu

Access: `admin`, `law`

Response: file `.xlsx` (binary).

### 7.2 POST `/import` — Quét file import từ điển

Access: `admin`, `law`

Content-Type: `multipart/form-data`

- `file`: bắt buộc
- `sheetName`: tùy chọn
- Giới hạn file: tối đa `20MB`.
- Định dạng hỗ trợ: `.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.csv`, `.tsv`, `.ods`.
- Cột bắt buộc:
  - `Thuật ngữ`
  - `Nội dung thuật ngữ`
- Dòng trống cả hai cột bắt buộc sẽ bị bỏ qua khi quét preview.

Response `200`: `{message,data:{previewId,summary,results,...}}`

### 7.3 POST `/import/confirm` — Xác nhận lưu import từ điển

Access: `admin`, `law`

**Request Body**:

```json
{
  "previewId": "6e992b67-013f-47f5-a4cf-4f29f1272a91"
}
```

**Response `200`** (approval tắt):

```json
{
  "message": "Lưu import từ điển thành công.",
  "data": {
    "summary": {
      "total": 50,
      "imported": 48,
      "created": 30,
      "updated": 18,
      "warnings": 2,
      "errors": 0,
      "skipped": 2
    },
    "results": []
  }
}
```

**Response `200`** (approval bật):

```json
{
  "message": "Đã gửi yêu cầu duyệt cho các thuật ngữ import hợp lệ.",
  "data": {
    "summary": {
      "total": 50,
      "queued": 48
    },
    "batch": {
      "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
      "module": "dictionary",
      "batchType": "IMPORT_DICTIONARY",
      "status": "PENDING_ALL"
    }
  }
}
```

### 7.4 GET `/check-duplicate` — Kiểm tra trùng thuật ngữ

Access: `admin`, `law`

Query: `term` (bắt buộc), `excludeId` (tùy chọn)

Response `200`: `{"exists": true|false}`

### 7.5 POST `/auto-annotate/bulk` — Bật/tắt auto annotate hàng loạt

Access: `admin`, `law`

**Request Body**:

```json
{
  "dictionaryIds": ["69c2106cca2a06e81283407d", "69c23aeeca2a06e8129811e1"],
  "enabled": true,
  "async": true
}
```

Ghi chú:
- `async` là tùy chọn và mặc định là `true` để tránh timeout khi đồng bộ chú thích trên số lượng câu hỏi lớn.
- Khi `async=true`, API trả về `jobId` để frontend polling.
- Job đồng bộ chạy theo cơ chế `cursor + batchWrite`, không đọc toàn bộ question trong một lần.
- Sau lượt quét chính, hệ thống có lượt quét bù theo `updatedAt` để hạn chế bỏ sót bản ghi bị chỉnh sửa trong thời gian job chạy.

Response:
- `200` (approval tắt): `{message,data:{totalTargets,resolvedTargets,changedCount,skippedCount,...}}`
- `202` (xử lý nền): `{message,data:{mode,jobId,status,...}}`

### 7.5.1 GET `/auto-annotate/bulk/jobs/:jobId` — Lấy trạng thái job cập nhật hàng loạt

Access: `admin`, `law`

Response `200`:

```json
{
  "message": "Lấy trạng thái job bật/tắt chú thích hàng loạt thành công.",
  "data": {
    "jobId": "9b2d3561-c7a2-42de-98d7-8b389c0845c8",
    "module": "dictionary",
    "action": "bulk_auto_annotate",
    "status": "completed",
    "progress": {
      "total": 12880,
      "processed": 12880,
      "percent": 100,
      "stage": "completed",
      "detail": {
        "updatedQuestions": 312
      },
      "updatedAt": 1760000003200
    },
    "createdAt": 1760000000000,
    "startedAt": 1760000000100,
    "finishedAt": 1760000003200,
    "expiresAt": 1760003603200,
    "result": {
      "message": "Đã bật tự động chú thích hàng loạt thành công.",
      "data": {
        "changedCount": 1188
      }
    },
    "error": null
  }
}
```

### 7.6 GET `/` — Danh sách thuật ngữ

Access: `admin`, `law`

Query: `search` (tùy chọn)

Response `200`: `{"data":[...]}`

### 7.7 GET `/:id` — Chi tiết thuật ngữ

Access: `admin`, `law`

Response `200`: `{"data": {...}}`

### 7.8 POST `/` — Tạo thuật ngữ

Access: `admin`, `law`

**Request Body**:

```json
{
  "term": "khoản 5 Điều 158 Luật Đất đai 2024",
  "definition": "Điều 158. Nguyên tắc, căn cứ, phương pháp định giá đất",
  "autoAnnotateEnabled": true
}
```

Response:
- `201` (approval tắt): `{message,data}`
- `202` (approval bật): `{message,data,approvalRequest}`

### 7.9 PUT `/:id` — Cập nhật thuật ngữ

Access: `admin`, `law`

Response:
- `200` (approval tắt): `{message,data}`
- `202` (approval bật): `{message,data,approvalRequest}`

### 7.10 DELETE `/:id` — Xóa thuật ngữ

Access: `admin`, `law`

Response:
- `204` (approval tắt)
- `202` (approval bật): `{message,data,approvalRequest}`

---

## 8. Announcement Module

Base Path: `/api/announcements`

### 8.1 GET `/check-duplicate` — Kiểm tra trùng tiêu đề

Access: `admin`

Query: `title` (bắt buộc), `excludeId` (tùy chọn)

Response `200`: `{"exists": true|false}`

### 8.2 GET `/` — Danh sách thông báo

Access: `admin`

Query: `status` (`active | expired`, tùy chọn)

Response `200`:

```json
{
  "data": [
    {
      "id": "69ddee74011427e7536069d0",
      "title": "Thông báo lịch thi",
      "targetUrl": "https://example.com",
      "type": "exam",
      "status": "active",
      "order": 1,
      "startDate": "2026-04-16T05:44:13.336Z",
      "endDate": null,
      "autoStartExecutedAt": null,
      "autoEndExecutedAt": null,
      "effectiveStatus": true
    }
  ]
}
```

### 8.3 POST `/` — Tạo thông báo

Access: `admin`

**Request Body**:

```json
{
  "title": "Thông báo lịch thi 2026",
  "targetUrl": "https://example.com/schedule",
  "type": "exam",
  "status": "active",
  "order": 1,
  "startDate": "2026-04-16T05:44:13.336Z",
  "endDate": null
}
```

Response:
- `201` (approval tắt): `{message,data}`
- `202` (approval bật): `{message,data,approvalRequest}`

Ràng buộc nghiệp vụ:

- `endDate` phải sau `startDate` (nếu có `endDate`).
- Khi thay đổi `startDate/endDate`, hệ thống reset marker `autoStartExecutedAt/autoEndExecutedAt` để cron tính lại trạng thái.

### 8.4 PUT `/reorder` — Cập nhật thứ tự hiển thị

Access: `admin`

**Request Body**:

```json
{
  "updates": [
    { "id": "69ddee74011427e7536069d0", "order": 1 },
    { "id": "69ddee74011427e7536069d5", "order": 2 }
  ]
}
```

Response:
- `200` (approval tắt): `{message,data:{updatedCount,totalRequested,normalizedCount}}`
- `202` (approval bật): `{message,data,approvalRequest}`

### 8.5 PUT `/:id` — Cập nhật thông báo

Access: `admin`

Response:
- `200` (approval tắt)
- `202` (approval bật)

### 8.6 DELETE `/:id` — Xóa thông báo

Access: `admin`

Response:
- `204` (approval tắt)
- `202` (approval bật)

### 8.7 Ghi chú field trạng thái/thứ tự (chuẩn mới)

- Backend chuẩn mới dùng `status` (`active|inactive`) và `order` (`>=0`) cho announcement.

---

## 9. Banner Module

Base Path: `/api/banners`

### 9.1 GET `/check-duplicate` — Kiểm tra trùng tiêu đề

Access: `admin`

Query: `title`, `excludeId`

Response `200`: `{"exists": true|false}`

### 9.2 GET `/` — Danh sách banner

Access: `admin`

**Response `200`** (raw array):

```json
[
  {
    "id": "69ddee74011427e753606a05",
    "title": "Banner tháng 4",
    "description": "Mô tả",
    "imageUrl": "https://...",
    "linkUrl": "https://...",
    "status": "active",
    "order": 1,
    "position": "HOME",
    "startDate": "2026-04-16T05:44:13.336Z",
    "endDate": null,
    "autoStartExecutedAt": null,
    "autoEndExecutedAt": null,
    "effectiveStatus": true
  }
]
```

### 9.3 POST `/` — Tạo banner

Access: `admin`

Content-Type: `multipart/form-data`

- Field text: `title`, `description`, `linkUrl`, `startDate`, `endDate`, `status`, `order`, `position`
- File: `image` (nếu không gửi file thì cần `imageUrl`)

Response:
- `201` (approval tắt): trả về raw object banner
- `202` (approval bật): `{message,data,approvalRequest}`

Ràng buộc nghiệp vụ:

- `endDate` phải sau `startDate`.
- Nếu không truyền `image` thì bắt buộc có `imageUrl` hợp lệ.
- `status` chỉ nhận `active | inactive` (mặc định `active`).
- `order` phải là số nguyên `>= 0`.
- `position` chỉ nhận `HOME | COURSE_HUB | EXAM_HUB | POPUP` (mặc định `HOME`).
- File media banner được lưu trên AWS S3 và trả URL public qua CloudFront nếu có cấu hình `AWS_S3_CDN_URL`.
- Cấu hình bắt buộc cho luồng upload S3: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET`.

### 9.4 PUT `/:id` — Cập nhật banner

Access: `admin`

Content-Type: `multipart/form-data` hoặc JSON.

Response:
- `200` (approval tắt): raw object banner
- `202` (approval bật): `{message,data,approvalRequest}`

Lưu ý:

- Khi cập nhật `startDate/endDate`, hệ thống reset marker auto để cron đồng bộ lại `status` theo lịch.

### 9.5 DELETE `/:id` — Xóa banner

Access: `admin`

Response:
- `200` (approval tắt):

```json
{
  "message": "Xóa banner thành công",
  "id": "69ddee74011427e753606a05"
}
```

- `202` (approval bật): `{message,data,approvalRequest}`

---

## 10. Video Ads Module

Base Path: `/api/video-ads`

### 10.1 GET `/check-duplicate` — Kiểm tra trùng tiêu đề

Access: `admin`

Query: `title`, `excludeId`

Response `200`: `{"exists": true|false}`

### 10.2 GET `/` — Danh sách video ads

Access: `admin`

**Response `200`** (raw array):

```json
[
  {
    "id": "69ddee74011427e753606a10",
    "title": "Video ads tháng 4",
    "description": "Mô tả",
    "videoUrl": "https://...",
    "linkUrl": "https://...",
    "status": "active",
    "order": 1,
    "position": "HOME",
    "startDate": "2026-04-16T05:44:13.336Z",
    "endDate": null,
    "autoStartExecutedAt": null,
    "autoEndExecutedAt": null,
    "effectiveStatus": true
  }
]
```

### 10.3 POST `/` — Tạo video ads

Access: `admin`

Content-Type: `multipart/form-data`

- Field text: `title`, `description`, `linkUrl`, `startDate`, `endDate`, `status`, `order`, `position`
- File: `video` (nếu không gửi file thì cần `videoUrl`)

Response:
- `201` (approval tắt): raw object video ad
- `202` (approval bật): `{message,data,approvalRequest}`

Ràng buộc nghiệp vụ:

- `endDate` phải sau `startDate`.
- Nếu không truyền `video` thì bắt buộc có `videoUrl` hợp lệ.
- `status` chỉ nhận `active | inactive` (mặc định `active`).
- `order` phải là số nguyên `>= 0`.
- `position` chỉ nhận `HOME | COURSE_HUB | EXAM_HUB | POPUP` (mặc định `HOME`).
- File media video ads được lưu trên AWS S3 và trả URL public qua CloudFront nếu có cấu hình `AWS_S3_CDN_URL`.
- Cấu hình bắt buộc cho luồng upload S3: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET`.

### 10.4 PUT `/:id` — Cập nhật video ads

Access: `admin`

Response:
- `200` (approval tắt): raw object video ad
- `202` (approval bật): `{message,data,approvalRequest}`

Lưu ý:

- Khi cập nhật `startDate/endDate`, hệ thống reset marker auto để cron đồng bộ lại `status` theo lịch.

### 10.5 DELETE `/:id` — Xóa video ads

Access: `admin`

Response:
- `200` (approval tắt):

```json
{
  "message": "Xóa video ads thành công",
  "id": "69ddee74011427e753606a05"
}
```

- `202` (approval bật): `{message,data,approvalRequest}`

### 10.6 Ghi chú field trạng thái/thứ tự/vị trí (chuẩn mới)

- Backend chuẩn mới dùng `status` (`active|inactive`), `order` (`>=0`) và `position` (`HOME|COURSE_HUB|EXAM_HUB|POPUP`) cho video ads.

---

## 11. User Module

Base Path: `/api/users`

### 11.1 GET `/` — Danh sách người dùng

Access: `admin`

Query:

- `page` (mặc định `1`)
- `limit` (mặc định `10`)
- `search` (tùy chọn)
- `platform` (tùy chọn):
  - `zalo`: chỉ lấy user có `provider='zalo'`
  - `flutter`: chỉ lấy user có `provider` thuộc `email|google|facebook|apple`

**Response `200`**:

```json
{
  "data": [
    {
      "id": "680d3b52739c4b6f56f2d005",
      "name": "Nguyễn Văn A",
      "phoneNumber": "0901234567",
      "email": "user@example.com",
      "gender": "male",
      "bod": "1998-08-20T00:00:00.000Z",
      "avatar": "",
      "provider": "email",
      "zaloId": null,
      "googleId": null,
      "facebookId": null,
      "appleId": null,
      "status": "active",
      "createdAt": "2026-04-27T07:32:34.000Z",
      "updatedAt": "2026-05-20T09:12:02.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  },
  "summary": {
    "total": 1,
    "active": 1,
    "inactive": 0
  }
}
```

### 11.2 GET `/:id` — Chi tiết người dùng

Access: `admin`

Response `200`: raw object user theo cấu trúc mới (`name`, `phoneNumber`, `provider`, `status`...).

### 11.3 PUT `/:id` — Cập nhật người dùng

Access: `admin`

Request Body: cập nhật linh hoạt theo field của cấu trúc mới.

- Nhóm hồ sơ:
  - `name`, `email`, `phoneNumber`, `gender`, `bod`, `avatar`
- Nhóm xác thực:
  - `password`, `provider`, `zaloId`, `googleId`, `facebookId`, `appleId`, `refreshTokens`
- Nhóm trạng thái:
  - `status` (`active|inactive`)

Lưu ý:

- Không còn nhận alias cũ như `displayName`, `phone`, `isActive`.
- `phoneNumber` được chuẩn hóa và kiểm tra định dạng số điện thoại Việt Nam ở cả validator và model.

Response `200`: raw object user sau cập nhật.

### 11.4 DELETE `/:id` — Xóa người dùng

Access: `admin`

Response `200`:

```json
{
  "message": "Xóa người dùng thành công."
}
```

---

## 12. Upload Module

Base Path: `/api/upload`

### 12.1 POST `/image` — Upload ảnh cho editor

Access: `admin`

Content-Type: `multipart/form-data`

- `image`: file ảnh bắt buộc.
- MIME được chấp nhận: `image/*`.
- Dung lượng tối đa: `20MB`.

Response `200`:

```json
{
  "url": "https://firebasestorage.googleapis.com/v0/b/..."
}
```

Ghi chú:

- Upload video ads không dùng endpoint này; upload video được xử lý trực tiếp tại `POST/PUT /api/video-ads`.
- Video ads giới hạn `video/*`, dung lượng tối đa `200MB`.

---

## 13. Validation Module

Base Path: `/api`

### 13.1 POST `/check-duplicate` — Kiểm tra trùng câu hỏi realtime

Access: `admin`, `law`

Ghi chú:

- Luồng kiểm tra realtime bỏ qua câu hỏi có `status=inactive`.

**Request Body**:

```json
{
  "type": "multiple-choice",
  "group": "co-so",
  "content": "Luật Đất đai 2024 có hiệu lực từ thời điểm nào?",
  "excludeId": "",
  "options": [
    { "label": "A", "text": "01/01/2024", "isCorrect": false },
    { "label": "B", "text": "01/08/2024", "isCorrect": true }
  ]
}
```

**Response `200`**:

```json
{
  "exists": true,
  "action": "exact",
  "targetId": "68073f56d80b0a1f3d2cb5a2",
  "message": "Câu hỏi này đã tồn tại trong hệ thống (trùng hoàn toàn)."
}
```

---

## 14. Approval Module

Base Path: `/api/approval`

Access chung: `admin`

Ghi chú:

- Cụm endpoint này chỉ khả dụng khi `APPROVAL_ENABLED=true`.
- Module nào đi qua luồng duyệt phụ thuộc `APPROVAL_MODULES`.
- Mặc định chỉ bật: `question, essay, exam, dictionary, topic, lesson, announcement`.
- `banner`, `video_ad` chỉ đi qua luồng duyệt khi được cấu hình thêm.

### 14.1 GET `/change-requests` — Danh sách request duyệt

Query:

- `status`: `PENDING | APPROVED | REJECTED | APPLIED | FAILED`
- `module`: `question | essay | exam | dictionary | topic | lesson | announcement | banner | video_ad`
- `operation`: `CREATE | UPDATE | DELETE`
- `search`, `page`, `limit`

Ghi chú:

- Mỗi item có metadata duyệt tại `review.reviewedBy` và `review.reviewedAt` để hiển thị người duyệt, thời gian duyệt.

**Response `200`**:

```json
{
  "data": {
    "items": [
      {
        "requestId": "10d0af3a-053b-4e5b-838a-ba5cde92c7b1",
        "module": "dictionary",
        "operation": "UPDATE",
        "status": "FAILED",
        "targetLabel": "Thuật ngữ: Bật tự động chú thích hàng loạt (645 thuật ngữ)",
        "review": {
          "reviewedBy": {
            "id": "6806f9e2d80b0a1f3d2cb4c1",
            "username": "admin001",
            "displayName": "Admin Boss"
          },
          "reviewedAt": "2026-04-30T09:21:18.120Z"
        }
      }
    ],
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
}
```

### 14.2 GET `/change-requests/:requestId` — Chi tiết request

Response `200`: `{"data": {...}}`

### 14.3 POST `/change-requests/:requestId/approve` — Duyệt request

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

Ghi chú:

- Với request từ điển dạng `bulk_auto_annotate`, API duyệt sẽ áp dụng cờ `autoAnnotateEnabled` trước.
- Đồng bộ annotation trên question chạy nền theo lô để giảm thời gian giữ request HTTP.

### 14.4 POST `/change-requests/:requestId/reject` — Từ chối request

Request Body: `{"reviewNote":"..."}`

Response `200`: `{message,data}`

Ghi chú:

- Hệ thống sẽ rollback dữ liệu trên test sau khi request được chuyển sang `REJECTED`.
- Trường hợp request `UPDATE` hoặc `DELETE` có bản ghi test đã được xóa bởi request `CREATE` bị từ chối trước đó, backend sẽ đánh dấu rollback `SUCCESS` theo cơ chế `skipped` thay vì báo lỗi.
- Trong `data.rollback.rollbackResult`, frontend có thể đọc:
  - `skipped: true`
  - `sourceRequestId`: mã request `CREATE` đã xử lý rollback trước đó.

### 14.5 POST `/change-requests/:requestId/retry` — Thử lại request FAILED

Request Body: `{"reviewNote":"..."}`

Response `200`: `{message,data}`

### 14.5.1 POST `/change-requests/approve-all` - Duyệt tất cả request theo bộ lọc

**Request Body**:

```json
{
  "reviewNote": "Duyệt theo bộ lọc đang hiển thị.",
  "mode": "strict",
  "async": true,
  "status": "PENDING",
  "module": "question",
  "search": "bulk_update_status"
}
```

Ghi chú:

- Request được xử lý theo thứ tự cũ -> mới (`createdAt ASC`, `batchOrder ASC`) để giữ đúng phụ thuộc create/update/delete.
- `status` chỉ nhận `PENDING` hoặc `FAILED` (khi `FAILED` hệ thống chạy luồng retry).
- `mode` hỗ trợ `strict | best_effort`.
- `async` là tùy chọn và mặc định là `true`; truyền `false` nếu cần chạy đồng bộ.
- Khi chạy nền, API trả `202` và frontend polling bằng `jobId`.
- Với request `dictionary bulk_auto_annotate` trong danh sách duyệt, phần đồng bộ annotation question được chạy nền theo lô để giảm thời gian chờ của job duyệt tất cả.

**Response `200`** (sync):

```json
{
  "message": "Da xu ly duyet tat ca request theo bo loc hien tai.",
  "data": {
    "operation": {
      "mode": "strict",
      "order": "oldest_first",
      "halted": false,
      "success": 12,
      "failed": 0,
      "skipped": 0,
      "totalCandidates": 12,
      "totalProcessed": 12,
      "results": []
    },
    "filter": {
      "status": "PENDING",
      "module": "question",
      "operation": "",
      "search": "bulk_update_status"
    }
  }
}
```

**Response `202`** (async):

```json
{
  "message": "Da nhan yeu cau duyet tat ca request. He thong dang xu ly nen.",
  "data": {
    "jobId": "89f7b28a-5e1f-4f6d-86f8-8e8f0b34b8a2",
    "action": "approve-all",
    "status": "pending",
    "mode": "async",
    "actionMode": "strict",
    "filter": {
      "status": "PENDING",
      "module": "question",
      "operation": "",
      "search": "bulk_update_status"
    }
  }
}
```

### 14.5.2 GET `/change-requests/action-jobs/:jobId` - Trang thai job duyet tat ca request

**Response `200`**:

```json
{
  "message": "Da lay trang thai job duyet tat ca request.",
  "data": {
    "jobId": "89f7b28a-5e1f-4f6d-86f8-8e8f0b34b8a2",
    "action": "approve-all",
    "mode": "strict",
    "status": "completed",
    "createdAt": 1760000000000,
    "startedAt": 1760000000123,
    "finishedAt": 1760000002456,
    "expiresAt": 1760003602456,
    "result": {
      "operation": {
        "mode": "strict",
        "order": "oldest_first",
        "halted": false,
        "success": 12,
        "failed": 0,
        "skipped": 0,
        "totalCandidates": 12,
        "totalProcessed": 12,
        "results": []
      }
    },
    "error": null
  }
}
```

### 14.6 GET `/import-batches` — Danh sách lô import

Query:

- `status`: `PENDING_ALL | PENDING_PARTIAL | APPLIED_ALL | REJECTED_ALL | PARTIAL_DONE`
- `module`, `batchType`, `search`, `page`, `limit`

Response `200`: `{"data":{"items":[...],"page":1,"limit":10,"total":1,"totalPages":1}}`

### 14.7 GET `/import-batches/:batchId` — Chi tiết lô import

Response `200`: `{"data":{"batch...","requests":[...]}}`

### 14.8 POST `/import-batches/:batchId/approve-all` — Duyệt toàn bộ lô

### 14.9 POST `/import-batches/:batchId/reject-all` — Từ chối toàn bộ lô

### 14.10 POST `/import-batches/:batchId/approve-selected` — Duyệt chọn lọc

### 14.11 POST `/import-batches/:batchId/reject-selected` — Từ chối chọn lọc

Request Body chuẩn cho 14.8-14.11:

```json
{
  "reviewNote": "Duyệt theo kết quả kiểm tra.",
  "mode": "best_effort",
  "async": true,
  "requestIds": [
    "9568b641-a8ab-4541-8c2c-5dba54ecf4b2",
    "ae76ac35-89b4-4fb5-b69c-29946f76d3b0"
  ]
}
```

Ghi chú:

- `requestIds` chỉ bắt buộc cho endpoint `approve-selected` và `reject-selected`.
- `mode`: `strict | best_effort`.
- `async` là tùy chọn và mặc định là `true`; truyền `false` nếu cần chạy đồng bộ.
- Khi chạy nền, API trả `202` và frontend polling bằng `jobId`.
- Frontend nên polling trạng thái job với chu kỳ khoảng `3000ms` để giảm tải request lặp.

**Response `200`** (sync):

```json
{
  "message": "Đã xử lý duyệt các request đã chọn trong lô.",
  "data": {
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
      "total": 74,
      "results": []
    }
  }
}
```

**Response `202`** (async):

```json
{
  "message": "Đã nhận yêu cầu xử lý lô duyệt. Hệ thống đang xử lý nền.",
  "data": {
    "jobId": "6ccf1f56-2fd0-42b8-99e9-4e58f316b5af",
    "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
    "action": "approve-selected",
    "requestIds": [
      "10d0af3a-053b-4e5b-838a-ba5cde92c7b1"
    ],
    "status": "pending",
    "mode": "async",
    "actionMode": "best_effort"
  }
}
```

### 14.12 GET `/import-batches/:batchId/action-jobs/:jobId` — Trạng thái job batch action

**Response `200`**:

```json
{
  "message": "Đã lấy trạng thái job xử lý lô duyệt.",
  "data": {
    "jobId": "6ccf1f56-2fd0-42b8-99e9-4e58f316b5af",
    "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
    "action": "approve-selected",
    "mode": "best_effort",
    "requestIds": ["10d0af3a-053b-4e5b-838a-ba5cde92c7b1"],
    "status": "completed",
    "createdAt": 1760000000000,
    "startedAt": 1760000000100,
    "finishedAt": 1760000004500,
    "expiresAt": 1760003604500,
    "result": {
      "batch": {
        "batchId": "ab7a5538-71f7-4ef3-91b9-74b8f71c5e6e",
        "status": "PARTIAL_DONE"
      },
      "operation": {
        "mode": "best_effort",
        "applied": 73,
        "failed": 1,
        "skipped": 0,
        "total": 74,
        "results": []
      }
    },
    "error": null
  }
}
```

---

## Question Voice (TTS)

### POST `/questions/voice/tts/jobs`

- Mục đích: Tạo job generate audio preview từ nội dung câu hỏi.
- Lưu ý: Endpoint này chưa upload file lên S3.

**Body**

```json
{
  "text": "Nội dung câu hỏi",
  "voiceCode": "",
  "speedRate": 1.0,
  "questionId": "6a0bfabd74c5f91947ac2fc2",
  "targetType": "question",
  "optionId": ""
}
```

- `speedRate` là tùy chọn, nhận trong khoảng `0.5` đến `2.0`:
  - `1.0`: tốc độ chuẩn.
  - `< 1.0`: đọc chậm hơn.
  - `> 1.0`: đọc nhanh hơn.

### GET `/questions/voice/tts/jobs/:jobId`

- Mục đích: Polling trạng thái job TTS.
- Khi `status=completed`, `result.previewAudioUrl` dùng để nghe thử.
- Lưu ý: Trạng thái completed của job vẫn chưa ghi file vào S3.

### POST `/questions/voice/tts/jobs/:jobId/commit`

- Mục đích: Xác nhận lưu audio lên S3 khi người dùng bấm submit form câu hỏi.
- Hành vi:
  - Chỉ upload/update S3 ở bước commit.
  - Nếu người dùng hủy hoặc không submit form thì không có ghi S3.

**Body**

```json
{
  "questionId": "6a0bfabd74c5f91947ac2fc2",
  "targetType": "question",
  "optionId": ""
}
```

**Response `200`**

```json
{
  "message": "Đã lưu audio câu hỏi lên S3 thành công.",
  "data": {
    "audioKey": "voices/questions/6a0bfabd74c5f91947ac2fc2/6a0bfabd74c5f91947ac2fc2.mp3",
    "audioUrl": "https://<cdn>/voices/questions/6a0bfabd74c5f91947ac2fc2/6a0bfabd74c5f91947ac2fc2.mp3",
    "questionId": "6a0bfabd74c5f91947ac2fc2",
    "targetType": "question",
    "optionId": "",
    "providerRequestId": "everai-request-id",
    "committedAt": 1760000000000
  }
}
```

**Ví dụ commit audio cho đáp án**

```json
{
  "questionId": "6a0bfabd74c5f91947ac2fc2",
  "targetType": "option",
  "optionId": "6a0bfabd74c5f91947ac2fd0"
}
```

- Khi `targetType = option`, file sẽ được lưu theo mẫu:
  - `voices/questions/<questionId>/options/<optionId>.mp3`

## TTS Abbreviation Dictionary

Base Path: `/api/tts-abbreviations`

### GET `/tts-abbreviations`

- Mục đích: Lấy danh sách từ viết tắt dùng cho luồng đọc TTS.
- Query:
  - `includeInactive` (optional, mặc định `true`): `true/false`.

### GET `/tts-abbreviations/:id`

- Mục đích: Lấy chi tiết một cấu hình từ viết tắt.

### POST `/tts-abbreviations`

- Mục đích: Tạo mới từ viết tắt cho TTS.

**Body**

```json
{
  "abbreviation": "HĐTTTL",
  "expansion": "Hợp đồng thuê mua nhà ở hình thành trong tương lai",
  "isActive": true,
  "priority": 100
}
```

### PUT `/tts-abbreviations/:id`

- Mục đích: Cập nhật cấu hình từ viết tắt.
- Body cho phép gửi một hoặc nhiều trường: `abbreviation`, `expansion`, `isActive`, `priority`.

### DELETE `/tts-abbreviations/:id`

- Mục đích: Xóa cấu hình từ viết tắt.

### Tích hợp vào luồng Question Voice (TTS)

- Khi gọi `POST /questions/voice/tts/jobs`, backend sẽ:
  - Chuẩn hóa nội dung câu hỏi.
  - Quét danh sách `tts_abbreviations` đang bật (`isActive=true`).
  - Thay thế từ viết tắt theo thứ tự `priority` giảm dần, rồi theo độ dài cụm giảm dần.
  - Gửi bản nội dung đã thay thế sang EverAI TTS.
- Kết quả job sẽ giữ thêm metadata `normalizedText`, `expandedText`, `appliedAbbreviations` để truy vết.

## Business Logic Notes

### 1. Cơ chế approval theo cấu hình

- Khi `APPROVAL_ENABLED=true`, các thao tác create/update/delete ở nhiều module sẽ trả `202` và tạo request duyệt.
- Module thực sự đi qua duyệt được quyết định bởi `APPROVAL_MODULES` (không phải module nào cũng luôn bật duyệt).
- Khi `APPROVAL_ENABLED=false`, hệ thống ghi trực tiếp vào DB chính, thường trả `200/201/204`.

### 2. Khác biệt response giữa module

- `topic`, `lesson`, `banner`, `video-ads`, `user` có endpoint trả raw object/array.
- Các module còn lại phần lớn trả envelope `{ message, data }` hoặc `{ data }`.

### 3. Import question/dictionary

- Luồng chuẩn: `import (preview)` → `confirm`.
- Question import hỗ trợ thêm polling job khi `async=true`.
- Dictionary import confirm hiện xử lý đồng bộ, không có endpoint job riêng.

### 4. Cơ chế lịch hiển thị marketing

- `announcement`, `video ad`, `banner` đều dùng `startDate`, `endDate`, `status` (`active | inactive`).
- `banner`, `video ad` có thêm `position` (`HOME | COURSE_HUB | EXAM_HUB | POPUP`).
- `effectiveStatus` là trạng thái hiển thị thực tế (virtual field), không phải cờ lưu cứng độc lập.
- Cron tự đồng bộ:
  - Announcement: mỗi 10 giây.
  - Banner/Video ad: mỗi 1 phút.
- Marker `autoStartExecutedAt`, `autoEndExecutedAt` dùng để tránh chạy lặp sai trạng thái ở cùng một mốc lịch.

## Performance considerations

### 1. Batch operations

- Duyệt lô lớn nên dùng `async=true` để tránh timeout HTTP.
- FE nên polling endpoint job status tới khi `completed/failed`.

### 2. Pagination

- `users` và `approval lists` đã hỗ trợ phân trang server-side.
- Nên luôn truyền `page/limit` để tránh tải toàn bộ dữ liệu khi bản ghi tăng lớn.
