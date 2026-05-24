# Data Model Reference

Tài liệu mô tả schema dữ liệu của backend theo các model Mongoose hiện tại. Nội dung bám theo source trong `src/models`.

## Module Structure

```text
src/models/
├── Admin.js
├── User.js
├── Question.js
├── Essay.js
├── Exam.js
├── Topic.js
├── Lesson.js
├── Dictionary.js
├── Announcement.js
├── Banner.js
├── VideoAd.js
├── ChangeRequest.js
├── ImportBatch.js
└── ChangeTargetMap.js
```

## Data Model (Mongoose)

### 1. `admins` (`Admin.js`)

- `username`: `String`, unique, lowercase, bắt buộc.
- `passwordHash`: `String`, bắt buộc.
- `displayName`: `String`.
- `roles`: `String[]`, mặc định `['admin']`.
- `isActive`: `Boolean`, mặc định `true`.
- `timestamps`: `createdAt`, `updatedAt`.
- `virtual`: `id`.

### 2. `users` (`User.js`)

- `name`: `String`, bắt buộc, trim.
- `email`: `String`, unique sparse, lowercase trim.
- `password`: `String`.
- `phoneNumber`: `String`, chuẩn hóa định dạng Việt Nam (`0xxxxxxxxx` hoặc `+84xxxxxxxxx`) trước khi lưu.
- `gender`: `String`, enum `male | female | other`, mặc định `other`.
- `bod`: `Date | null`.
- `avatar`: `String`.
- `provider`: `String`, enum `email | zalo | google | facebook | apple`, bắt buộc.
- `zaloId`: `String`, unique sparse.
- `googleId`: `String`, unique sparse.
- `facebookId`: `String`, unique sparse.
- `appleId`: `String`, unique sparse.
- `refreshTokens`: `String[]`, mặc định `[]`.
- `status`: `String`, enum `active | inactive`, mặc định `active`.
- `timestamps`, `virtual id`.

### 3. `questions` (`Question.js`)

#### Field chính

- `content`: `String`, bắt buộc.
- `options[]`:
  - `key`: `String`, bắt buộc.
  - `text`: `String`, bắt buộc.
  - `isCorrect`: `Boolean`, mặc định `false`.
  - `audioKey`: `String`, mặc định rỗng, ví dụ `voices/questions/<questionId>/options/<optionId>.mp3`.
- `category`: `String`, bắt buộc, có index.
- `topicNumber`: `Number | null`, `[1..14]`, có index.
- `explanation`: `String`, mặc định rỗng.
- `isLawUpdating`: `Boolean`.
- `isPriority`: `Boolean`.
- `youtubeUrl`: `String`.
- `audioKey`: `String` (khóa object audio mp3 trên S3, ví dụ `voices/questions/<questionId>/<questionId>.mp3`).
- `annotations[]`:
  - `term`, `dictionaryId`, `startIndex`, `endIndex`, `field`, `optionIndex`.
- `lastEditedBy`:
  - `id`, `username`, `displayName`.

#### Khác

- `timestamps`, `virtual id`.

### 4. `essays` (`Essay.js`)

- `content`: `String`, bắt buộc.
- `category`: `String`, bắt buộc, có index.
- `topicNumber`: `Number | null`, `[1..14]`, có index.
- `keywords`: `String[]`.
- `isVerified`: `Boolean`.
- `isLawUpdating`: `Boolean`.
- `isPriority`: `Boolean`.
- `annotations[]`: cùng cấu trúc annotation như `questions`.
- `lastEditedBy`.
- `timestamps`, `virtual id`.

### 5. `exams` (`Exam.js`)

- `name`: `String`, bắt buộc.
- `category`: `String`, bắt buộc, có index.
- `type`: `multiple-choice | essay`, mặc định `multiple-choice`.
- `time`: `Number`, mặc định `7200`.
- `questions[]`:
  - `order`: `Number`, bắt buộc.
  - `questionId`: `ObjectId`, ref `Question`, bắt buộc.
- `timestamps`, `virtual id`.

### 6. `topics` (`Topic.js`)

- `topicName`: `String`, bắt buộc.
- `category`: `String`, bắt buộc, có index.
- `description`: `String`.
- `timestamps`, `virtual id`.

### 7. `lessons` (`Lesson.js`)

- `lessonName`: `String`, bắt buộc.
- `order`: `Number`, bắt buộc.
- `topicId`: `ObjectId`, ref `Topic`, bắt buộc, có index.
- `category`: `String`, bắt buộc.
- `description`: `String`.
- `content`: `String`, bắt buộc.
- `imageUrl`: `String`, bắt buộc.
- `timestamps`, `virtual id`.

### 8. `dictionaries` (`Dictionary.js`)

- `term`: `String`, bắt buộc, trim, có index.
- `definition`: `String`, bắt buộc.
- `autoAnnotateEnabled`: `Boolean`, mặc định `false`.
- `timestamps`, `virtual id`.

### 9. `announcements` (`Announcement.js`)

- `title`: `String`, bắt buộc.
- `targetUrl`: `String`.
- `type`: `String`, mặc định `info`.
- `status`: `String`, enum `active | inactive`, mặc định `active`.
- `order`: `Number`, mặc định `0`.
- `startDate`: `Date`, mặc định `Date.now`.
- `endDate`: `Date | null`.
- `autoStartExecutedAt`: `Date | null`.
- `autoEndExecutedAt`: `Date | null`.
- `virtual effectiveStatus`: tính theo `status`, `startDate`, `endDate`.
- `timestamps`, `virtual id`.

### 10. `banners` (`Banner.js`)

- `title`: `String`, bắt buộc.
- `description`: `String`.
- `imageUrl`: `String`, bắt buộc.
- `linkUrl`: `String`.
- `status`: `String`, enum `active | inactive`, mặc định `active`.
- `order`: `Number`, mặc định `0`.
- `position`: `String`, enum `HOME | COURSE_HUB | EXAM_HUB | POPUP`, mặc định `HOME`.
- `startDate`: `Date`.
- `endDate`: `Date | null`.
- `autoStartExecutedAt`: `Date | null`.
- `autoEndExecutedAt`: `Date | null`.
- `virtual effectiveStatus`.
- `timestamps`, `virtual id`.

### 11. `video_ads` (`VideoAd.js`)

- `title`: `String`, bắt buộc.
- `description`: `String`.
- `videoUrl`: `String`, bắt buộc.
- `linkUrl`: `String`.
- `status`: `String`, enum `active | inactive`, mặc định `active`.
- `order`: `Number`, mặc định `0`.
- `position`: `String`, enum `HOME | COURSE_HUB | EXAM_HUB | POPUP`, mặc định `HOME`.
- `startDate`: `Date`.
- `endDate`: `Date | null`.
- `autoStartExecutedAt`: `Date | null`.
- `autoEndExecutedAt`: `Date | null`.
- `virtual effectiveStatus`.
- `timestamps`, `virtual id`.

#### Ghi chú chuẩn field marketing (2026-05)

- `announcements`, `banners`, `video_ads` dùng thống nhất `status`, `order` (và `position` với banner/video).
- Backend không còn nhận alias cũ `isActive`, `priority` cho các module marketing.

### 12. `change_requests` (`ChangeRequest.js`)

#### Enum

- `module`:
  - `question`, `essay`, `exam`, `dictionary`, `topic`, `lesson`, `announcement`, `banner`, `video_ad`.
- `operation`:
  - `CREATE`, `UPDATE`, `DELETE`.
- `status`:
  - `PENDING`, `APPROVED`, `REJECTED`, `APPLIED`, `FAILED`.
- `batchType`:
  - `IMPORT_QUESTION`, `IMPORT_DICTIONARY` (hoặc rỗng).
- `rollback.status`:
  - `''`, `SUCCESS`, `FAILED`.

#### Field chính

- `requestId`: unique.
- `idempotencyKey`: unique.
- `category`, `targetId`, `batchId`, `batchOrder`, `batchStt`.
- `targetLabel`, `summary`.
- `payload`.
- `preview.before`, `preview.after`, `preview.changedFields[]`.
- `requestedBy`.
- `staging.testTargetId`, `staging.stagedAt`.
- `review.reviewedBy`, `review.reviewedAt`, `review.reviewNote`.
- `apply.appliedAt`, `apply.appliedBy`, `apply.applyResult`, `apply.lastError`.
- `rollback.attemptedAt`, `rollback.rolledBackAt`, `rollback.rollbackResult`, `rollback.lastError`.
- `timestamps`.

#### Index

- `{ status: 1, createdAt: -1 }`
- `{ module: 1, targetId: 1 }`
- `{ batchId: 1, batchOrder: 1, createdAt: 1 }`
- `{ 'requestedBy.username': 1, createdAt: -1 }`

### 13. `import_batches` (`ImportBatch.js`)

#### Enum `status`

- `PENDING_ALL`
- `PENDING_PARTIAL`
- `APPLIED_ALL`
- `REJECTED_ALL`
- `PARTIAL_DONE`

#### Field chính

- `batchId`: unique.
- `module`, `batchType`.
- `category`, `fileName`, `sheetName`.
- `createdBy`.
- `summary`:
  - `total`, `createCount`, `updateCount`,
  - `warningCount`, `errorCount`, `skippedCount`,
  - `pendingCount`, `appliedCount`, `rejectedCount`, `failedCount`.
- `timestamps`.

#### Index

- `{ status: 1, createdAt: -1 }`
- `{ module: 1, createdAt: -1 }`
- `{ category: 1, createdAt: -1 }`
- `{ 'createdBy.username': 1, createdAt: -1 }`

### 14. `change_target_maps` (`ChangeTargetMap.js`)

- `module`: enum module approval, có index.
- `productionTargetId`: `String`, bắt buộc.
- `testTargetId`: `String`, bắt buộc.
- `sourceRequestId`: `String`.
- `timestamps`.

#### Index

- Unique: `{ module: 1, productionTargetId: 1 }`
- Non-unique: `{ module: 1, testTargetId: 1 }`

### 15. `tts_abbreviations` (`TtsAbbreviation.js`)

- `abbreviation`: `String`, bắt buộc.  
  Từ viết tắt gốc dùng để dò trong nội dung câu hỏi trước khi gửi sang TTS.
- `abbreviationKey`: `String`, bắt buộc, `unique`, có index.  
  Khóa chuẩn hóa (không phân biệt hoa/thường) để chống trùng dữ liệu.
- `expansion`: `String`, bắt buộc.  
  Nội dung đầy đủ dùng để thay thế cho từ viết tắt.
- `isActive`: `Boolean`, mặc định `true`, có index.  
  Chỉ bản ghi `isActive=true` mới tham gia thay thế trong luồng tạo giọng đọc.
- `priority`: `Number`, mặc định `0`, có index.  
  Ưu tiên thay thế; số lớn hơn sẽ được xử lý trước.
- `timestamps`, `virtual id`.

#### Index

- Unique: `{ abbreviationKey: 1 }`
- Non-unique: `{ isActive: 1 }`, `{ priority: -1 }`

## Security & Data Notes

### 1. Dữ liệu nhạy cảm

- `admins.passwordHash` chỉ lưu hash, không lưu plaintext.
- Refresh token không nằm trong model `Admin`, được quản lý qua collection riêng từ service auth.

### 2. Dữ liệu marker chú thích

- `questions.content`, `questions.explanation`, `questions.options[].text`, `essays.content` có thể lưu marker chú thích dạng `{{term - dictionaryId}}`.
- Field `annotations[]` lưu range theo text đã giải mã.

### 3. Quan hệ dữ liệu

- `lessons.topicId` liên kết `topics`.
- `exams.questions[].questionId` liên kết `questions`.
- Approval dùng `change_target_maps` để map id test/production.

## Performance Considerations

### 1. Truy vấn danh sách

- Các field có index ưu tiên cho màn hình list:
  - `category`, `topicNumber`, `status`, `module`, `createdAt`.

### 2. Apply lô và cleanup

- Các thao tác thay đổi hàng loạt (`import`, `cleanup annotation`, `auto-annotate`) sử dụng `bulkWrite` để giảm round-trip.
