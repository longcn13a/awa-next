# Cấu trúc catalog

- `currency/`: tìm kiếm và dropdown tiền tệ; controller và repository cùng thuộc tính năng này.
- `unit/`: tìm kiếm và truy vấn danh mục đơn vị.
- `dropdown/`: các route dropdown còn lại, truy vấn danh mục và adapter procedure. Các route có phạm vi đơn vị dùng `scoped-dropdown.*`; hai procedure dùng `procedural-dropdown.repository.ts`.
- `shared/`: validation và tùy chọn tìm kiếm thực sự dùng chung cho nhiều danh mục.

Khi chuyển thêm nghiệp vụ, tạo thư mục theo tính năng hoặc nhóm danh mục có cùng ranh giới và đặt controller, service, repository liên quan tại đó. Không thêm code của tính năng mới trực tiếp vào gốc `catalog/`. Các controller và repository dropdown hiện tại vẫn chứa nhiều danh mục; khi mở rộng một nhóm cụ thể, tách nhóm đó cùng test và giữ nguyên route, quyền và hành vi của nhóm khác.
