Bạn hãy đóng vai Senior Software Architect.

Hãy xây dựng "Project Constitution" (Quy chuẩn dự án) cho project này.

Công nghệ & Kiến trúc Backend (ccmg-zalominiapp-service):
- Kiến trúc: Modular Monolith (tách theo domain modules `src/modules/*`), có Public API / Outbox / Idempotency để sẵn sàng tách service sau này.
- Framework: NestJS 11 (Express adapter)
- Runtime: Node.js, TypeScript
- Database: MongoDB + Mongoose 9
- Realtime: Socket.IO (@nestjs/websockets)
- Auth: JWT, bcrypt, Google/Apple/Zalo social
- Validation: class-validator + class-transformer
- Jobs/Schedule: @nestjs/schedule
- API Docs: Swagger
- Storage: AWS S3
- Logging/Ops: Winston (+ Loki), Prometheus
- Cache: cache-manager
- Security/Rate Limit: @nestjs/throttler, Helmet
- Testing: Jest (+ e2e)
- Quality: ESLint, Prettier, dependency-cruiser
- Deploy: Docker, GitHub Actions

Công nghệ Frontend (ccmg-admin-page-fe):
- Cốt lõi: React 19 + TypeScript, react-router-dom v7
- State & Call API: Zustand, React Query (@tanstack/react-query)
- UI/Styling: Ant Design (antd), Tailwind CSS, styled-components, @craftjs/core
- Form: react-hook-form
- Kiến trúc: Feature-based (src/features/*), tách Page và Component tái sử dụng (src/components/*)

Quy chuẩn cần bao gồm:
1. Kiến trúc dự án
2. Quy tắc chia module
3. Coding Convention
4. Quy tắc đặt tên
5. Quy tắc viết API
6. Quy tắc DTO
7. Quy tắc Repository
8. Quy tắc Service
9. Quy tắc Migration
10. Quy tắc xử lý Exception
11. Quy tắc Logging
12. Quy tắc Comment
13. Quy tắc Review Code
14. Quy tắc Performance
15. Quy tắc Security

Yêu cầu:
- Tuân thủ SOLID
- Clean Architecture
- Repository chỉ truy cập Database
- Business Logic chỉ nằm trong Service
- DTO chỉ validate dữ liệu
- Không duplicate code
- Code dễ maintain
- Có khả năng scale
- Comment bằng tiếng Việt
- Không comment kiểu AI

Viết dưới dạng Markdown.
