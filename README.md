# AWA Next — backend mới

Dự án NestJS/TypeScript khởi tạo độc lập trong repository backend cũ. Chưa có API nghiệp vụ, kết nối database, xác thực hay phân quyền; **không triển khai production**.

Lưu ý: `.gitignore` ở repository cha hiện bỏ qua `/awa-next`; các file trong thư mục này chưa được Git cha theo dõi. Cần thống nhất repository/vị trí lưu và bỏ ignore phù hợp trước khi bàn giao qua Git.

## Bắt đầu / tiếp tục session

1. Đọc [AGENTS.md](AGENTS.md), [bảng tiến độ](docs/PROGRESS.md), [nhật ký](docs/SESSION_LOG.md), rồi các tài liệu được liên kết trong đó.
2. Giữ nguyên thay đổi sẵn có của dự án cũ. Không chạy migration hay ghi database production.
3. Chọn việc tiếp theo và cập nhật bằng chứng, rủi ro, bước tiếp sau mỗi session.

## Chạy cục bộ

Cần Node.js 24 hoặc 26 LTS và npm; phiên bản Node thực tế cùng dependency phải được kiểm chứng. Tại `awa-next/`:

```sh
npm install
npm run typecheck
npm test
npm run build
npm start
```

`GET http://127.0.0.1:3000/health/live` chỉ kiểm tra process HTTP sống, không chứng minh sẵn sàng phục vụ hay database hoạt động. Biến `PORT`, `HOST` lấy trực tiếp từ môi trường; `.env.example` là tài liệu mẫu, chưa có bộ tự nạp `.env`. Mặc định chỉ nghe localhost. Dự án chưa có lockfile vì môi trường khởi tạo không có npm; sau khi cài phải tạo và commit `package-lock.json`, chạy quét dependency và kiểm tra scripts trước khi dùng.

## Tài liệu

- [Kế hoạch tổng thể](docs/MASTER_PLAN.md)
- [Danh mục nghiệp vụ và tiêu chí đối chiếu](docs/BUSINESS_INVENTORY.md)
- [Tiến độ và bước tiếp theo](docs/PROGRESS.md)
- [Nhật ký session](docs/SESSION_LOG.md)
- [Quy trình làm việc và nghiệm thu](docs/WORKFLOW.md)
- [Quy tắc coding và nguồn tham khảo](docs/CODING_RULES.md)
