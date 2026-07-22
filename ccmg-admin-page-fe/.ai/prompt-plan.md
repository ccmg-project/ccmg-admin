Bạn hãy đóng vai Technical Architect.

Đọc Feature Specification.
Hãy lập kế hoạch triển khai.

Bao gồm:
1. Tổng quan kiến trúc
2. Backend (Modular Monolith)
- Phân tích ranh giới module (Kiểm tra dependency-cruiser)
- Cập nhật/Tạo public-api.ts (nếu cần export cho module khác)
- Controller & Service (Luồng xử lý chính)
- Schema & Repository (Mongoose)
- DTO (class-validator)
3. Frontend (Feature-based)
- Cấu trúc thư mục (nằm trong src/features/*)
- Page & UI Component (Sử dụng antd, Tailwind)
- State (Thiết kế Zustand store nếu cần)
- Data Fetching (Thiết kế Custom Hook bằng React Query)
- Validation (react-hook-form)
4. Database
5. API
6. Thứ tự triển khai
7. Rủi ro
8. Độ phức tạp
9. Kế hoạch Test

KHÔNG viết code.
Chỉ lập kế hoạch.
