# Backend Processing Rules

Tài liệu này mô tả các quy tắc xử lý nghiệp vụ trọng tâm của backend, bám theo code thực tế trong `controllers`, `middlewares`, `services`, `utils`, `validators`.

## Module Structure

```text
src/
├── controllers/
├── middlewares/
├── services/
│   ├── approval/
│   ├── dictionary/
│   ├── question/
│   ├── exam/
│   ├── announcement/
│   ├── banner/
│   ├── videoAds/
│   └── system/
├── utils/
└── validators/
```

## Service Coverage Map

### 1. Nhóm `auth`

- Vai trò: xác thực đăng nhập, refresh token, logout theo phiên và theo toàn bộ thiết bị.
- File:
  - `src/services/auth/authService.js`

### 2. Nhóm `question`

- Vai trò: CRUD câu hỏi, import/export Excel, kiểm tra trùng, xử lý annotation.
- File:
  - `src/services/question/questionService.js`
  - `src/services/question/core/questionAnnotationService.js`
  - `src/services/question/core/questionDuplicateService.js`
  - `src/services/question/core/questionSharedService.js`
  - `src/services/question/voice/questionVoiceService.js`
  - `src/services/question/voice/everAiTtsProviderService.js`
  - `src/services/question/import/questionImportService.js`

- Quy tắc bổ sung cho TTS:
  - Chỉ cho phép tạo audio khi đã có `questionId`.
  - Audio câu hỏi lưu theo mẫu `voices/questions/<questionId>/<questionId>.mp3`.
  - Audio đáp án lưu theo mẫu `voices/questions/<questionId>/options/<optionId>.mp3`.
  - Dữ liệu lưu trong `Question` là `audioKey` (key S3), không lưu full URL CDN.
  - `src/services/question/import/questionImportSpreadsheetService.js`
  - `src/services/question/import/questionImportPreviewProcessorService.js`
  - `src/services/question/import/questionImportConfirmProcessorService.js`
  - `src/services/question/import/questionImportStoreService.js`
  - `src/services/question/export/questionSpreadsheetExportService.js`

### 3. Nhóm `essay`, `exam`, `topic`, `lesson`

- Vai trò: xử lý nghiệp vụ khối học liệu.
- File:
  - `src/services/essay/essayService.js`
  - `src/services/exam/examService.js`
  - `src/services/topic/topicService.js`
  - `src/services/lesson/lessonService.js`

### 4. Nhóm `dictionary`

- Vai trò: quản lý thuật ngữ, auto-annotate, cleanup annotation, import từ điển.
- File:
  - `src/services/dictionary/dictionaryService.js`
  - `src/services/dictionary/dictionaryAutoAnnotationService.js`
  - `src/services/dictionary/dictionaryAnnotationCleanupService.js`
  - `src/services/dictionary/dictionaryImportPreviewStoreService.js`

### 5. Nhóm `announcement`, `banner`, `videoAds`

- Vai trò: quản lý dữ liệu marketing và trạng thái hiển thị theo lịch.
- File:
  - `src/services/announcement/announcementService.js`
  - `src/services/announcement/announcementOrderService.js`
  - `src/services/banner/bannerService.js`
  - `src/services/videoAds/videoAdService.js`

### 6. Nhóm `user`

- Vai trò: truy vấn và cập nhật tài khoản người dùng cuối.
- File:
  - `src/services/user/userService.js`

### 7. Nhóm `approval`

- Vai trò: staging, review/apply/retry, rollback, trình bày dữ liệu duyệt.
- File điều phối chính:
  - `src/services/approval/approvalService.js`
  - `src/services/approval/approvalStagingService.js`
  - `src/services/approval/approvalBatchService.js`
  - `src/services/approval/approvalConfig.js`
- File lõi:
  - `src/services/approval/core/changeTargetMapService.js`
  - `src/services/approval/core/presentationService.js`
  - `src/services/approval/core/queryHelperService.js`
  - `src/services/approval/core/sharedService.js`
  - `src/services/approval/core/stagingModelService.js`
- File request:
  - `src/services/approval/request/requestCrudService.js`
  - `src/services/approval/request/requestReviewService.js`
  - `src/services/approval/request/requestTargetResolverService.js`
- File apply theo module:
  - `src/services/approval/apply/announcement/applyAnnouncementService.js`
  - `src/services/approval/apply/announcement/applyAnnouncementDuplicateService.js`
  - `src/services/approval/apply/banner/applyBannerService.js`
  - `src/services/approval/apply/banner/applyBannerDuplicateService.js`
  - `src/services/approval/apply/dictionary/applyDictionaryService.js`
  - `src/services/approval/apply/essay/applyEssayService.js`
  - `src/services/approval/apply/exam/applyExamService.js`
  - `src/services/approval/apply/exam/applyExamResolverService.js`
  - `src/services/approval/apply/lesson/applyLessonService.js`
  - `src/services/approval/apply/question/applyQuestionService.js`
  - `src/services/approval/apply/topic/applyTopicService.js`
  - `src/services/approval/apply/topic/applyTopicLessonResolverService.js`
  - `src/services/approval/apply/videoAds/applyVideoAdsService.js`
  - `src/services/approval/apply/videoAds/applyVideoAdsDuplicateService.js`
- File staging theo module:
  - `src/services/approval/staging/announcement/stagingAnnouncementService.js`
  - `src/services/approval/staging/banner/stagingBannerService.js`
  - `src/services/approval/staging/dictionary/stagingDictionaryService.js`
  - `src/services/approval/staging/essay/stagingEssayService.js`
  - `src/services/approval/staging/exam/stagingExamService.js`
  - `src/services/approval/staging/lesson/stagingLessonService.js`
  - `src/services/approval/staging/question/stagingQuestionService.js`
  - `src/services/approval/staging/topic/stagingTopicService.js`
  - `src/services/approval/staging/videoAds/stagingVideoAdsService.js`
- File rollback:
  - `src/services/approval/rollback/rollbackBuilderService.js`
  - `src/services/approval/rollback/rollbackExecutionService.js`

### 8. Nhóm `security`, `system`, `production`

- Vai trò: bảo mật runtime, cron đồng bộ trạng thái lịch, truy cập DB production.
- File:
  - `src/services/security/securityLogger.js`
  - `src/services/security/tokenBlacklist.js`
  - `src/services/system/cronJobService.js`
  - `src/services/production/productionModelService.js`

## Capabilities

### 1. Request Pipeline

Luồng chuẩn của một API:

1. Route nhận request.
2. `authenticate` giải mã JWT từ cookie hoặc Bearer token.
3. `authorize` kiểm tra role theo route.
4. `validateRequest` kiểm tra body bằng Joi (nếu có schema).
5. Controller gọi service nghiệp vụ.
6. `errorHandler` chuẩn hóa lỗi trả về JSON.

### 2. Middleware Contracts

#### `authenticate.js`

- Nguồn token:
  - `req.cookies.accessToken`, hoặc
  - `Authorization: Bearer <token>`.
- Từ chối khi:
  - thiếu token (`401`),
  - token nằm trong blacklist (`401`),
  - token hết hạn/không hợp lệ (`401`),
  - payload có `type` khác `access` (`401`).
- Gắn thông tin vào `req.user`:
  - `id`, `username`, `roles[]`.

#### `authorize.js`

- Nhận danh sách `allowedRoles`.
- Route không truyền role (`allowedRoles=[]`) vẫn cho qua sau khi đã authenticate.
- Trả `403` khi user không có bất kỳ role phù hợp.

#### `validateRequest.js`

- Dùng `validateAsync` với cấu hình:
  - `abortEarly: false`,
  - `stripUnknown: true`,
  - `convert: true`.
- Dữ liệu đã chuẩn hóa nằm ở `req.validatedBody`.
- Lỗi Joi trả:
  - `status: 400`,
  - `message`,
  - `details[]` theo `path`.

#### Upload middleware

- `uploadExcelMiddleware.js`
  - Giới hạn `20MB`.
  - Hỗ trợ `.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.csv`, `.tsv`, `.ods`.
  - Kiểm tra cả extension và MIME.
- `uploadMiddleware.js`
  - Chỉ nhận `image/*`, giới hạn `20MB`.
- `uploadVideoMiddleware.js`
  - Chỉ nhận `video/*`, giới hạn `200MB`.

#### `errorHandlers.js`

- `notFoundHandler`: trả `404` khi route không tồn tại.
- `errorHandler`:
  - Chuẩn hóa lỗi Multer về `400`,
  - Trả `{ message, details? }`,
  - Thêm `stack` ở môi trường non-production.

### 3. Validation Rules (Joi)

#### Authentication

- `authValidator.loginSchema`
  - `username` tối thiểu 3 ký tự.
  - `password` tối thiểu 6 ký tự.

#### Question (multiple-choice)

- `questionValidator.createQuestionSchema`
  - Nội dung được normalize trước khi kiểm tra.
  - Tối thiểu 2 đáp án.
  - Đúng 1 đáp án `isCorrect=true`.
  - `topicNumber` bắt buộc trong `[1..14]`.
  - Ràng buộc chuyên đề theo danh mục:
    - `CO_SO` chỉ nhận `topicNumber` từ `1..12`.
    - `CHUYEN_MON` chỉ nhận `topicNumber` từ `13..14`.
  - `status` nếu có nhập chỉ nhận `active | inactive | outDate`.
  - `annotations` tối đa 100.
  - `annotations[].term` không giới hạn độ dài; chỉ yêu cầu còn nội dung sau `trim`.
  - `youtubeUrl` bắt buộc đúng URI nếu có giá trị.
- `questionValidator.bulkUpdateQuestionTopicSchema`
  - `questionIds[]` bắt buộc, tối thiểu 1, không giới hạn tối đa.
  - `topicNumber` bắt buộc trong `[1..14]`.
  - Khi bật approval, hệ thống gom các câu hợp lệ thành một request nhóm với `action=bulk_update_topic_number`.
  - `targetId` của request nhóm được tạo theo tập `questionId` thực tế (kèm scope chuyên đề) để tránh va chạm giữa các đợt bulk khác nhau.
  - Ở luồng apply request nhóm, `category` không bắt buộc ở cấp request; backend lấy theo từng phần tử trong `updates[]`.
  - Hỗ trợ `async=true` để chuyển xử lý sang job nền và frontend polling theo `jobId`.
- `questionValidator.bulkUpdateQuestionStatusSchema`
  - `questionIds[]` bắt buộc, tối thiểu 1, không giới hạn tối đa.
  - `status` bắt buộc, chỉ nhận `active | inactive | outDate`.
  - Khi bật approval, hệ thống gom các câu hợp lệ thành một request nhóm với `action=bulk_update_status`.
  - `targetId` của request nhóm được tạo theo tập `questionId` thực tế (kèm scope trạng thái) để tránh va chạm giữa các đợt bulk khác nhau.
  - Ở luồng apply request nhóm, `category` không bắt buộc ở cấp request; backend lấy theo từng phần tử trong `updates[]`.
  - Với request cũ thiếu payload chuẩn, backend có cơ chế fallback đọc dữ liệu bulk từ `preview.before/preview.after`.
  - Hỗ trợ `async=true` để chuyển xử lý sang job nền và frontend polling theo `jobId`.
- `questionValidator.bulkDeleteQuestionSchema`
  - `questionIds[]` bắt buộc, tối thiểu 1, không giới hạn tối đa.
  - `topicNumber` là metadata tùy chọn, chỉ nhận `[1..14]` nếu có truyền.
  - Khi bật approval, hệ thống gom các câu hợp lệ thành một request nhóm với `action=bulk_delete_question`.
  - `targetId` của request nhóm được tạo theo tập `questionId` thực tế (kèm scope chuyên đề) để tránh request xóa khác chuyên đề bị chặn chéo.
  - Ở bước kiểm tra phụ thuộc, request bulk question chỉ chặn nhau khi thực sự giao nhau theo `questionId`.
  - Hỗ trợ `async=true` để chuyển xử lý sang job nền và frontend polling theo `jobId`.
- `questionValidator.syncQuestionExamHistorySchema`
  - Chỉ nhận cờ `async` (tùy chọn).
  - Mặc định xử lý async để tránh timeout khi collection `examhistories` lớn.

#### Essay

- `essayValidator.createEssaySchema`
  - `content` sau normalize tối thiểu 10 ký tự.
  - `category` chỉ nhận `CO_SO | CHUYEN_MON`.
  - `keywords` tối thiểu 1 phần tử.
  - `annotations[].term` không giới hạn độ dài; chỉ yêu cầu còn nội dung sau `trim`.

#### Exam

- `examValidator.createCourseExamSchema`
  - Danh sách câu hỏi không trùng `questionId`.
  - Trắc nghiệm `CO_SO` phải đúng 40 câu.
  - Trắc nghiệm `CHUYEN_MON` phải đúng 40 câu.
  - Chỉ chấp nhận câu hỏi trắc nghiệm đang ở trạng thái `active`.
  - Mỗi câu trong danh sách phải đúng chuyên đề theo danh mục bộ đề:
    - Bộ đề `CO_SO` chỉ chấp nhận câu hỏi có `topicNumber` từ `1..12`.
    - Bộ đề `CHUYEN_MON` chỉ chấp nhận câu hỏi có `topicNumber` từ `13..14`.
  - Bắt buộc thỏa công thức phân bổ chuyên đề:
    - `CO_SO`: mỗi chuyên đề `1..12` tối thiểu `1` câu và tổng nhóm chuyên đề `1..3` tối thiểu `17` câu.
    - `CHUYEN_MON`: chuyên đề `13` đúng `20` câu, chuyên đề `14` đúng `20` câu.
  - Luồng random trắc nghiệm trả lỗi chẩn đoán theo từng chuyên đề khi không đủ dữ liệu:
    - `tổng`: số câu active của chuyên đề trong kho.
    - `khả dụng không trùng`: số câu còn dùng được sau khi loại trùng nội dung trong cùng bộ đề.
  - `time` là số nguyên phút trong `[1..10080]`.
  - `status` nếu có nhập chỉ nhận `active | inactive | outDate`.
- `examValidator.createEssayExamSchema`
  - Dùng cùng rule chuẩn hóa payload exam.
  - `status` nếu có nhập chỉ nhận `active | inactive | outDate`.
- `examValidator.bulkUpdateExamStatusSchema`
  - `examIds[]` bắt buộc, tối thiểu 1, không giới hạn tối đa.
  - `status` bắt buộc, chỉ nhận `active | inactive | outDate`.
  - Khi bật approval, hệ thống gom các bộ đề hợp lệ thành một request nhóm với `action=bulk_update_exam_status`.
  - Payload nhóm lưu `updates[]` gồm `examId`, `category`, `type`, `name`, `nameFingerprint`, `currentStatus` để hỗ trợ map id khi test/prod lệch nhau.
  - Luồng rollback chấp nhận fallback từ `preview.before.items` để khôi phục trạng thái theo từng bản ghi.
  - Hỗ trợ `async=true` để chuyển xử lý sang job nền và frontend polling theo `jobId`.

#### Dictionary

- `dictionaryValidator`
  - `term` tối đa 255 ký tự.
  - `definition` bắt buộc.
  - `bulk auto-annotate` yêu cầu `dictionaryIds[]` không rỗng.
  - `bulk auto-annotate` hỗ trợ cờ `async`, mặc định `true`, và có endpoint polling job theo `jobId`.

#### Announcement

- `announcementValidator`
  - `title`, `targetUrl`, `type`, `startDate` bắt buộc ở luồng tạo.
  - `reorder` yêu cầu danh sách `{ id, order>=0 }`.

#### Banner / Video Ads

- `adValidator`
  - Banner chuẩn mới dùng `status` (`active/inactive`), `order` (`>=0`), `position` (`HOME/COURSE_HUB/EXAM_HUB/POPUP`).
  - Video Ads dùng cùng chuẩn `status` (`active/inactive`), `order` (`>=0`) và `position` (`HOME/COURSE_HUB/EXAM_HUB/POPUP`).
  - Nếu có cả `startDate` và `endDate` thì `endDate > startDate`.

#### User

- `userValidator.updateUserSchema`
  - Hỗ trợ alias field:
    - tên: `name/userName/displayName`,
    - điện thoại: `phone/phoneNumber`.
  - Chuẩn hóa email về lowercase.
  - Chuẩn hóa `gender` về `Nam/Nữ/Khác`.

#### Approval

- `approvalValidator`
  - Query list request/batch có enum cố định.
  - Request approve-all (`/approval/change-requests/approve-all`) nhận bộ lọc `status/module/operation/search`.
  - `status` của request approve-all chỉ cho phép `PENDING | FAILED`.
  - Batch action hỗ trợ `mode: strict | best_effort`.
  - Batch selected yêu cầu `requestIds[]`.

### 4. Text Normalize và Duplicate Detection

#### `utils/textSanitizer.js`

- `normalizeQuestionContent`:
  - chuẩn hóa Unicode NFC,
  - loại bỏ ký tự ẩn,
  - gộp whitespace.
- `normalizeOptionText`:
  - bỏ prefix nhãn (`A.`, `B)`, ...),
  - chuẩn hóa dấu câu cuối câu,
  - viết hoa ký tự đầu.
- `normalizeExplanationText`:
  - làm sạch xuống dòng, dấu `;` dư, khoảng trắng đuôi.

#### `utils/multipleChoiceDuplicate.js`

- Khóa so trùng dựa trên:
  - `contentKey` (nội dung đã normalize + lowercase + bỏ punctuation),
  - `optionState` gồm tập đáp án và tập đáp án đúng.
- `pickBestCompatibleOptionCandidate` chọn bản ghi đích theo thứ tự ưu tiên:
  1. trùng hoàn toàn tập đáp án,
  2. trùng hoàn toàn tập đáp án đúng,
  3. giao cắt đáp án lớn hơn,
  4. sai khác đối xứng nhỏ hơn,
  5. `updatedAt` mới hơn.

#### `services/question/core/questionDuplicateService.js`

- Chuẩn hóa category về `CO_SO` / `CHUYEN_MON`.
- Khi so trùng câu hỏi trắc nghiệm (thủ công/import/realtime), backend bỏ qua bản ghi có `status=inactive`.
- Khi import ở mode approval:
  - so trùng trên cả test + production,
  - ưu tiên target tồn tại ở test để tạo request cập nhật.
- Chặn gửi trùng request import đang `PENDING/APPROVED`.

#### Đồng bộ snapshot câu hỏi vào examhistories

- API kiểm tra usage:
  - `GET /categories/:category/questions/:questionId/exam-histories/usage`
  - Trả về `hasExamHistories`, `historyDocCount`, `answerRefCount`, `outdatedAnswers`, `outdatedHistoryDocs`, `canSyncExamHistories` để frontend bật/tắt nút đồng bộ theo đúng dữ liệu lệch thực tế.
- API đồng bộ:
  - `POST /categories/:category/questions/:questionId/exam-histories/sync`
  - Khi bật approval cho module question, API đồng bộ tạo request duyệt với `payload.action=sync_exam_history_snapshot` và `targetId=questionId` để dùng lại cơ chế chặn phụ thuộc theo từng câu hỏi.
  - Ở chế độ approval, cờ `async` của API sync không tham gia điều phối xử lý nền vì luồng duyệt đã quản lý trạng thái bất đồng bộ.
  - Chạy theo job nền của module question (`action=sync_exam_history_snapshot`).
  - Nếu toàn bộ snapshot trong `examhistories` đã đồng bộ (`outdatedAnswers=0`), backend trả `409` và không tạo request duyệt.
- Quy tắc cập nhật:
  - Chỉ cập nhật phần hiển thị snapshot trong `answers[]`:
    - `questionSnapshot.content`
    - `questionSnapshot.options`
    - `questionSnapshot.explanation`
    - `questionStatus`
  - Không can thiệp dữ liệu kết quả làm bài (`chosenOption`, `isCorrect`, `score`, `isPassed`, ...).
  - Hỗ trợ cả `answers.questionId` dạng `string` và `ObjectId` để tương thích dữ liệu cũ/mới.

### 5. Annotation Markup và Đồng bộ chú thích

#### Marker format

- Dạng lưu DB: `{{term - dictionaryId}}`.
- Tiện ích:
  - `encodeTextWithAnnotationMarkup`,
  - `decodeTextWithAnnotationMarkup`,
  - `stripAnnotationMarkupByDictionaryId`,
  - `countAnnotationMarkupByDictionaryId`.

#### Lưu payload câu hỏi / tự luận

- `questionAnnotationStorage.buildStoredQuestionPayloadWithMarkup`:
  - chèn marker vào `content`, `explanation`, từng `options[i].text`.
- `questionAnnotationService.sanitizeAnnotations`:
  - hợp lệ hóa range,
  - chống trùng range trong cùng field,
  - tương thích dữ liệu cũ chưa có range.

#### Đồng bộ auto-annotate từ dictionary

- `dictionaryAutoAnnotationService`
  - quét theo field: `content`, `explanation`, `option`.
  - ưu tiên match dài hơn để tránh thuật ngữ ngắn “ăn” thuật ngữ dài.
  - tie-break cố định theo `dictionaryId` rồi `term` để kết quả ổn định.
  - không ghi đè lên annotation đang tồn tại ở vùng overlap.
  - xử lý theo `cursor + batchWrite` để không nạp toàn bộ question vào RAM.
  - nhường event-loop định kỳ trong lúc quét để giảm nguy cơ nghẽn polling job.
  - có lượt quét bù theo `updatedAt > syncStartedAt` để giảm rủi ro sót bản ghi bị sửa trong lúc job đang chạy.
  - có callback tiến độ (`stage/processed/total/percent`) để job store trả realtime cho frontend polling.
- `questionAnnotationService.buildAutoAnnotationsFromDictionarySnapshot`
  - dùng chung cho create/update/import của câu hỏi trắc nghiệm.
  - áp dụng thứ tự xử lý cố định theo `content -> option -> explanation`.
- `questionService.prepareMultipleChoicePayloadForChangeRequest`
  - chuẩn hóa payload trước khi tạo request duyệt để đảm bảo cùng logic với luồng ghi trực tiếp.

#### Cleanup khi xóa dictionary

- `dictionaryAnnotationCleanupService`
  - gỡ reference khỏi `annotations[]`,
  - gỡ marker trong `content/explanation/options.text`,
  - cập nhật đồng loạt bằng `bulkWrite`.

### 6. Import Question Workflow

#### Preview (`POST /questions/import`)

- Parse workbook:
  - tự phát hiện header row tốt nhất,
  - bỏ qua dòng ẩn,
  - hỗ trợ sheet cụ thể.
- Cột bắt buộc:
  - `Câu Hỏi`, `Đáp án`, `Đáp án đúng`, `Chuyên đề`, `Import`.
- Cột tùy chọn:
  - `Giải thích`, `Sửa đổi`, `Ưu tiên`.
  - `Status` (`active | inactive | outDate`).
- Ràng buộc dữ liệu:
  - `Chuyên đề` là cột bắt buộc, chỉ nhận số nguyên trong `1..14`.
  - Danh mục `CO_SO` chỉ nhận chuyên đề `1..12`.
  - Danh mục `CHUYEN_MON` chỉ nhận chuyên đề `13..14`.
  - Cột `Status` là tùy chọn:
    - Không có cột `Status`: không lấy trạng thái từ file import.
    - Có cột `Status` nhưng để trống: mặc định `inactive`.
    - Có giá trị: chỉ nhận `active | inactive | outDate`.
  - Cảnh báo trùng nội dung khác bộ đáp án được tách nguồn rõ ràng:
    - Trùng với dữ liệu đang hiệu lực trong hệ thống.
    - Trùng với dòng khác ngay trong file import.
- Kết quả:
  - `results[]`,
  - `importQueue[]`,
  - lưu phiên preview in-memory có TTL 30 phút,
  - lưu kèm snapshot dictionary auto-annotate.

#### Confirm (`POST /questions/import/confirm`)

- Hỗ trợ 2 mode:
  - `direct`: ghi trực tiếp DB chính.
  - `approval_queue`: tạo request duyệt.
- Có thể chạy nền:
  - tạo `jobId`,
  - poll trạng thái job.
- Trạng thái job in-memory:
  - `pending`, `running`, `completed`, `failed`.
- Luồng auto-annotate:
  - `direct`: dùng một snapshot dictionary chung cho toàn bộ queue confirm.
  - `approval_queue`: ưu tiên snapshot đã lưu trong preview để giữ nhất quán giữa 2 bước preview/confirm.

### 6.1 Export Question Workbook

- API: `GET /api/questions/export`.
- Service dựng file: `questionSpreadsheetExportService.buildMultipleChoiceExportWorkbookBuffer`.
- Cấu trúc export:
  - Giữ nguyên bộ cột import chuẩn và bổ sung thêm cột `Status` ở cuối dòng.
  - Tạo đồng thời các nhóm sheet:
    - Theo `category`.
    - Theo `topicNumber` (`TOPIC_<so_chuyen_de>`).
    - Theo `status` (`STATUS_<trang_thai>`).
- Quy tắc tên sheet:
  - Tự làm sạch ký tự không hợp lệ của Excel.
  - Bảo đảm không trùng tên trong cùng workbook.
  - Giới hạn tối đa 31 ký tự theo quy tắc Excel.

### 7. Approval Runtime Rules

#### Cấu hình

- `APPROVAL_ENABLED=true`:
  - mount route `/api/approval`,
  - create/update/delete của module có bật approval sẽ trả `202`.
- `APPROVAL_MODULES`:
  - module mặc định: `question, essay, exam, dictionary, topic, lesson, announcement`.
  - `banner`, `video_ad` chỉ đi qua approval khi được thêm vào biến môi trường.

#### DB topology

- Main DB: dữ liệu test/staging đang thao tác.
- Approval DB: `change_requests`, `import_batches`, `change_target_maps`.
- Production DB: dữ liệu production thật để apply.

#### Batch action

- `approve-all/reject-all/approve-selected/reject-selected`.
- Request-level approve-all:
  - Endpoint: `POST /approval/change-requests/approve-all`.
  - Chạy theo thứ tự `createdAt ASC`, `batchOrder ASC` (cũ -> mới) để giữ đúng phụ thuộc create/update/delete.
  - Tận dụng lại guard phụ thuộc `ensureNoBlockingPreviousRequests` của từng request đơn, không tách riêng một nhánh logic khác.
  - Có khóa mềm để tránh chạy đồng thời nhiều tác vụ duyệt tất cả.
  - Có endpoint polling trạng thái job nền: `GET /approval/change-requests/action-jobs/:jobId`.
- Với request `dictionary bulk auto-annotate`:
  - bước staging chỉ cập nhật cờ `autoAnnotateEnabled` của thuật ngữ mục tiêu để phản hồi nhanh.
  - bước apply sẽ đưa tác vụ đồng bộ annotation vào hàng đợi nền theo lô (gom nhiều request cùng lúc).
  - job duyệt request có thể hoàn tất trước, còn đồng bộ annotation tiếp tục chạy nền để tránh timeout khi duyệt tất cả.
- `mode`:
  - `best_effort`: xử lý tối đa bản ghi hợp lệ.
  - `strict`: dừng theo quy tắc của action khi có lỗi.
- `async` là tùy chọn và mặc định `true`; truyền `false` nếu cần chạy đồng bộ.
- Khi frontend polling trạng thái job nền, chu kỳ khuyến nghị là `3000ms` để giảm tải request lặp.

#### Quy ước update với Mongoose

- Các lệnh `findOneAndUpdate/findByIdAndUpdate/findOneAndReplace` dùng `returnDocument: 'after'` thay cho `new: true`.
- Mục tiêu là giữ nguyên hành vi trả bản ghi sau cập nhật, đồng thời loại bỏ cảnh báo deprecation ở runtime.

#### Rule reject và rollback test
- Với action `sync_exam_history_snapshot`, stage chỉ tạo preview trên test và không ghi dữ liệu test, nên reject sẽ rollback theo dạng no-op (SUCCESS + skippedRollback).

- Khi reject request, backend luôn cân nhắc rollback dữ liệu trên test để tránh lệch trạng thái với queue duyệt.
- Nếu request `UPDATE/DELETE` tham chiếu đến bản ghi test đã bị xóa từ trước do request `CREATE` bị reject và rollback thành công, backend đánh dấu rollback `SUCCESS` theo dạng `skipped`.
- Payload rollback trong trường hợp `skipped` có `sourceRequestId` để tra ngược request `CREATE` liên quan.

### 8. Marketing Schedule Rules (`startDate/endDate`)

`announcement`, `video_ad`, `banner` dùng `status` (`active|inactive`). Các module dùng chung nguyên tắc:

- Có `startDate` đã tới hạn:
  - đặt trạng thái hiển thị về bật (`status=active`),
  - ghi `autoStartExecutedAt`.
- Có `endDate` đã quá hạn:
  - đặt trạng thái hiển thị về tắt (`status=inactive`),
  - ghi `autoEndExecutedAt`.
- Marker `auto*ExecutedAt` giúp tránh xử lý lặp cho cùng một mốc.
- Cron:
  - announcement: mỗi 10 giây.
  - banner/video ads: mỗi 1 phút.
- Mỗi vòng cron có cờ chống chạy chồng (`isAnnouncementSyncRunning`, `isMediaSyncRunning`).

## Security & RBAC

### 9. Quy tắc lưu trữ media cho Banner/Video Ads

- Banner image và video ads media dùng chung service `src/services/storage/s3StorageService.js`.
- Biến môi trường ưu tiên theo thứ tự:
  - Chuẩn backend: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_S3_CDN_URL`.
- URL trả về cho client:
  - Nếu có `AWS_S3_CDN_URL` thì trả URL CDN.
  - Nếu không có thì trả URL trực tiếp từ S3.
- Khi xóa bản ghi banner/video ads:
  - Nếu URL thuộc S3/CDN hiện tại thì backend xóa object tương ứng.
  - Nếu URL là file legacy (ví dụ Firebase cũ) thì backend bỏ qua an toàn và chỉ xóa bản ghi DB.

### Bổ sung chuẩn field marketing (2026-05)

- Announcement chuẩn mới dùng `status` (`active|inactive`) và `order` (`>=0`).
- Video Ads chuẩn mới dùng `status` (`active|inactive`), `order` (`>=0`) và `position` (`HOME|COURSE_HUB|EXAM_HUB|POPUP`).
- Banner vẫn dùng chuẩn `status/order/position` như tài liệu hiện tại.
- Luồng cron lịch hiển thị (`startDate/endDate`) đồng bộ trực tiếp theo `status`.

### Authentication

- Cookie auth được bật `httpOnly`.
- `secure` và `sameSite` phụ thuộc `NODE_ENV`.
- Logout sẽ:
  - đưa access token vào blacklist,
  - thu hồi refresh token theo `jti`.

### Authorization

- Approval và user management: `admin` only.
- Nhóm learning/dictionary: `admin` hoặc `law` tùy route.

### Rate Limit

- Global limiter: `1000 req / 10 phút` (production).
- Auth limiter: `100 req / 10 phút` (production).

## Error Contract

Mọi lỗi đều trả JSON:

```json
{
  "message": "Mô tả lỗi",
  "details": [
    {
      "path": "fieldName",
      "message": "Nội dung lỗi"
    }
  ]
}
```

Quy ước mã trạng thái:

- `400`: body/query/file không hợp lệ.
- `401`: chưa đăng nhập hoặc token không hợp lệ.
- `403`: không đủ quyền.
- `404`: không tìm thấy dữ liệu.
- `409`: xung đột nghiệp vụ (trùng dữ liệu).
- `500`: lỗi hệ thống.

## Performance Considerations

### 1. Bulk Operations

- Auto-annotate cleanup dùng `bulkWrite`.
- Import confirm xử lý theo queue, hỗ trợ async job.

### 2. Indexing

- `change_requests`: index cho `status`, `module`, `batchId`.
- `import_batches`: index cho `status`, `module`, `createdAt`.
- `questions/essays/topics/...`: index theo trường lọc chính (`category`, `topicNumber`, `term`, ...).

### 3. Query Scope

- Nhiều API list đã giới hạn field khi truy vấn để giảm payload.
- Approval list/batch list dùng phân trang server-side.
