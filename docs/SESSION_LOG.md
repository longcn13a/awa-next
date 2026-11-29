# Nhật ký session

Ghi mới nhất lên đầu; không ghi credential, token, dữ liệu khách hàng hoặc chi tiết có thể tiết lộ bí mật.

## 2026-11-29 — Khởi tạo kế hoạch và skeleton

- **Mục tiêu:** tạo dự án NestJS + TypeScript mới cùng kế hoạch, bảng tiến độ và cơ chế bàn giao xuyên session.
- **Bối cảnh:** backend cũ ở thư mục cha, có thay đổi chưa commit; tồn tại song song SQL Server/PostgreSQL và migration chưa hoàn tất. Không sửa các thay đổi đó. Người dùng chưa chỉ định đường dẫn nên tạo `awa-next/` trong workspace, không khởi tạo Git riêng.
- **Đã thực hiện:** tạo source ứng dụng tối thiểu với Fastify adapter, endpoint liveness và test HTTP, cấu hình TypeScript/npm; tạo README, hướng dẫn agent, kế hoạch, bảng nghiệp vụ, workflow và log này.
- **Đã kiểm tra:** đọc cấu trúc và tài liệu migration, kiểm tra `git status`, kiểm tra Node/npm trong PATH; tra tài liệu Nest/Node chính thức. Chưa chạy dependency install, build, test, ứng dụng, npm audit hoặc database vì không có `node`/`npm` trong PATH. Phiên bản package khai báo chưa được xác minh qua cài đặt thực tế; chưa có lockfile.
- **Không kết luận:** skeleton chưa được xác thực chạy; endpoint health chỉ là liveness, không phải readiness; chưa có auth hoặc chức năng nghiệp vụ và chưa thể triển khai production.
- **Tiếp theo:** xem `PROGRESS.md` mục Ưu tiên session tiếp theo. Cần xác nhận phạm vi, owner, tải, địa điểm triển khai và identity provider trong quá trình khảo sát.
- **Bổ sung theo yêu cầu:** tham khảo nguồn GitHub của NestJS, OWASP và Node.js Best Practices; viết `CODING_RULES.md` và nối vào `AGENTS.md`. Đây là quy tắc review, chưa cấu hình hoặc chạy lint/CI.
- **Kiểm tra bổ sung:** ba file JSON cấu hình đọc được bằng PowerShell. `.gitignore` của repository cha đang có thay đổi sẵn và ignore `/awa-next`, nên toàn bộ project mới chưa hiển thị trong Git; không sửa thay đổi hiện có, cần chốt cách quản lý version.
