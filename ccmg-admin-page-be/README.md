# CCMG Admin Page - Backend

API backend sử dụng Express và Firebase Admin để quản lý ngân hàng câu hỏi trong Firestore.

## Cấu trúc thư mục

```
ccmg-admin-page-be/
├── package.json
├── README.md
├── .gitignore
└── src/
		├── index.js
		├── config/
		│   └── firebase.js
		├── controllers/
		│   └── questionController.js
		├── middlewares/
		│   ├── errorHandlers.js
		│   └── validateRequest.js
		├── routes/
		│   └── questionRoutes.js
		├── services/
		│   └── questionService.js
		└── validators/
				└── questionValidator.js
```

## Chuẩn bị và Chạy dự án

### 1. Yêu cầu hệ thống
- Node.js ≥ 18
- Firebase Project đã được tạo.

### 2. Cài đặt Dependencies

Tại thư mục gốc (`ccmg-admin-page-be`):

```powershell
npm install
```

### 3. Cấu hình Firebase & Biến môi trường

Đây là bước **QUAN TRỌNG NHẤT**. Bạn cần file `.env` chứa service account key để backend có thể giao tiếp với Firestore.

1.  Truy cập Firebase Console -> Project Settings -> Service accounts.
2.  Nhấn **Generate new private key** để tải file JSON về.
3.  Tạo file `.env` tại thư mục gốc backend, copy nội dung key vào các biến tương ứng:

```env
PORT=4000
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk@...
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
FIREBASE_DATABASE_URL=https://your-project-id.firebaseio.com
```

> **Lưu ý với Windows**: Khi paste Private Key vào `.env`, hãy đảm bảo ký tự xuống dòng `\n` được giữ nguyên trong chuỗi string, hoặc format lại thành 1 dòng. Nếu gặp lỗi `PEM routines`, hãy kiểm tra kỹ biến này.

### 4. Chạy Server

**Chế độ Development** (khuyên dùng, hỗ trợ hot-reload):

```powershell
npm run dev
```

**Chế độ Production**:

```powershell
npm start
```

Server sẽ chạy mặc định tại: `http://localhost:4000`.


## API chính

### POST `/api/courses/:courseId/questions`

Tạo câu hỏi trắc nghiệm mới trong Firestore sub-collection `listquestion` của khoá học.

**Body mẫu**

```json
{
	"content": "Nguyên tắc đạo đức 'Trung thành' yêu cầu điều gì?",
	"answers": [
		{ "label": "A", "text": "Đảm bảo điều khoản có lợi cho khách hàng" },
		{ "label": "B", "text": "Cố tình giới thiệu bất động sản giá cao" },
		{ "label": "C", "text": "Từ chối tiết lộ thông tin tài chính" },
		{ "label": "D", "text": "Tư vấn cho người bán sửa chữa nhà" }
	],
	"correctLabel": "A",
	"explanation": "Đặt lợi ích khách hàng lên hàng đầu.",
	"youtubeUrl": "https://youtu.be/example"
}
```

Nếu không gửi `correctLabel`, có thể dùng `correctIndex` (0-based) hoặc gắn `isCorrect: true` cho đúng một đáp án. Giá trị `correctLabel` chỉ dùng để xác định đáp án đúng khi xử lý, không được lưu trong Firestore.

### GET `/api/courses/:courseId/questions`

Trả về danh sách câu hỏi đã lưu cho khoá học.

## Ghi chú Firestore

- Dữ liệu được lưu theo cấu trúc `courses/{courseId}/listquestion/{questionId}`.
- Trường `answers` trong Firestore là object, key = nhãn đáp án (A, B, C, ...), value = nội dung.
- `correctIndex` được lưu dạng chuỗi "0", "1", ... để tương thích cấu trúc đang sử dụng; song song lưu `correctLabel`.
- Document chỉ chứa các trường: `answers`, `content`, `correctIndex`, `explanation`, `youtubeUrl`.

## Tiếp theo

- Bổ sung xác thực người dùng (Firebase Auth token) cho các route.
- Thêm API chỉnh sửa, xoá câu hỏi, hỗ trợ câu hỏi tự luận.
- Viết test tự động (Jest/Supertest) và cấu hình CI.