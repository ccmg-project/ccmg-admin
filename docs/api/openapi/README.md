# CCMG OpenAPI (Modular)

Tài liệu OpenAPI được tách theo domain để dễ bảo trì:

- `root.yaml`: file gốc tham chiếu đến tất cả domain
- `components.yaml`: security schemes, parameters, schemas dùng chung
- `auth.yaml`, `questions.yaml`, `exams.yaml`, ...: khai báo endpoint theo module

## Các bước bundle

Chạy lệnh sau tại thư mục gốc repo:

```bash
npx @redocly/cli bundle "docs/api/openapi/root.yaml" -o "docs/api/openapi.yaml"
```

File kết quả để chia sẻ cho Swagger/Postman:

- `docs/api/openapi.yaml`

## Quy tắc cập nhật

1. Sửa endpoint trong file domain tương ứng (`*.yaml`).
2. Nếu thay đổi schema dùng chung, cập nhật `components.yaml`.
3. Bundle lại `openapi.yaml`.

## Ràng buộc xác thực và phân quyền

- Mặc định toàn bộ API dùng `BearerAuth` (khai báo global trong `root.yaml`).
- API công khai (không cần token): `healthz`, `auth/login`, `auth/refresh`, `auth/logout`.
- API yêu cầu xác thực:
  - **Admin + Law**: `questions`, `exams`, `essays`, `topics`, `lessons`, `dictionaries`, `validation/check-duplicate`.
  - **Chỉ Admin**: `announcements`, `approvals`, `users`, `banners`, `video-ads`, `upload/image`.
- Nhóm `approvals` chỉ khả dụng khi backend bật cấu hình approval (`isApprovalEnabled()`).
