# Hướng dẫn bổ sung cho AWA Next

Làm theo chỉ dẫn người dùng và quy định cấp cao hơn. Đây là dự án mới cạnh backend cũ `../awa-be`; không reset hoặc ghi đè thay đổi sẵn có. Chỉ dẫn trong `../awa-be/AGENTS.md` áp dụng cho repository đó khi làm việc ở đó.

## Khởi đầu mỗi session

1. Đọc `docs/PROGRESS.md`, phần mới nhất của `docs/SESSION_LOG.md`, `docs/WORKFLOW.md`, `docs/CODING_RULES.md`, rồi các mục liên quan trong `docs/MASTER_PLAN.md` và `docs/BUSINESS_INVENTORY.md`.
2. Kiểm tra `git status --short`, các thay đổi và test liên quan. Xem `../awa-be/POSTGRESQL_TODO.md`, `../awa-be/POSTGRESQL_SCHEMA_NOTES.md`, `../awa-be/MIGRATION_HANDOFF.md` khi đụng migration hoặc dữ liệu.
3. Chỉ đánh dấu hoàn tất khi có bằng chứng; không suy đoán quy tắc nghiệp vụ từ tên module hoặc coi test mock là kiểm thử DB thật.
4. Trước khi kết thúc, cập nhật bảng tiến độ, nhật ký và bước tiếp theo cụ thể; ghi file, lệnh, kết quả, hạn chế và quyết định còn chờ. Không ghi secrets, token hoặc dữ liệu thật nhạy cảm.

## Ranh giới an toàn

Không thay đổi schema/dữ liệu production, deploy hoặc thao tác phá hủy khi chưa được yêu cầu và có quyền thích hợp. Giữ hợp đồng API cũ đến khi có quyết định thay đổi. Các test ghi database phải dùng môi trường, quyền và dữ liệu phù hợp; không dựa vào quyền đối với `csfa` để giả định được phép thao tác mọi database.

Yêu cầu lịch sử đang tạm hoãn xử lý race condition, constraint và locking trong migration PostgreSQL cũ. Chỉ ghi nhận, lên phương án và test không phá hủy; không tự thay đổi các cơ chế này khi chưa có chỉ đạo mới. Không coi yêu cầu hoãn đó là chấp nhận rủi ro cho nghiệm thu production.
