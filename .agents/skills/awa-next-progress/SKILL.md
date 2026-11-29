---
name: awa-next-progress
description: Theo dõi và tiếp tục công việc xây dựng backend AWA Next qua nhiều session; đọc kế hoạch, bảng tiến độ và nhật ký, thực hiện nhiệm vụ được yêu cầu rồi cập nhật bằng chứng bàn giao. Dùng khi làm việc với dự án AWA Next, không áp dụng cho dự án khác.
---

# Tiếp tục dự án AWA Next

## Khôi phục bối cảnh

- Xác định thư mục dự án AWA Next đang mở; nếu không rõ, kiểm tra `D:\Project\AWA\awa-next`. Đọc `AGENTS.md` và các chỉ dẫn áp dụng ở thư mục tổ tiên. Kiểm tra trạng thái Git và giữ nguyên thay đổi có sẵn.
- Đọc `docs/PROGRESS.md`, mục mới nhất trong `docs/SESSION_LOG.md`, `docs/WORKFLOW.md` và `docs/CODING_RULES.md`. Đọc các mục liên quan trong `docs/MASTER_PLAN.md` và `docs/BUSINESS_INVENTORY.md`; truy cập tài liệu migration và code backend cũ khi công việc liên quan.
- Đối chiếu trạng thái tài liệu với code, tests và môi trường thực tế; không coi giả định hay hồ sơ cũ là bằng chứng hiện hành. Xác định nhiệm vụ theo yêu cầu mới nhất của người dùng; khi được yêu cầu tiếp tục, chọn công việc ưu tiên trong bảng tiến độ.

## Thực hiện và bàn giao

- Lần theo caller, hợp đồng API, quyền, dữ liệu, transaction, procedure và test liên quan trước khi thay đổi. Tôn trọng ranh giới dự án, quyền truy cập, yêu cầu nghiệp vụ đã được xác nhận và các thay đổi chưa commit.
- Không đưa secrets hay dữ liệu nhạy cảm vào code, test, log hoặc tài liệu. Không thao tác schema/dữ liệu production, triển khai hay thao tác phá hủy khi chưa được yêu cầu và có quyền phù hợp. Yêu cầu lịch sử hoãn xử lý race condition/constraint/locking cần được đối chiếu với chỉ đạo mới nhất; không coi việc hoãn là chấp nhận rủi ro production.
- Chạy kiểm thử phù hợp và phân biệt kết quả mock, integration DB thật, đối chiếu nghiệp vụ và kiểm thử tải. Ghi rõ điều chưa kiểm tra; chỉ đánh dấu hoàn thành khi có bằng chứng tương ứng.
- Trước khi kết thúc công việc có thay đổi, cập nhật `docs/PROGRESS.md` và thêm mục mới nhất trong `docs/SESSION_LOG.md`: phạm vi, file, kiểm thử và kết quả, hạn chế/rủi ro, quyết định còn chờ và bước tiếp theo cụ thể. Giữ tài liệu là nguồn trạng thái, không sao chép nội dung có thể lỗi thời vào skill.
- Nếu người dùng chỉ hỏi trạng thái, đọc và báo cáo trung thực, không tự sửa tiến độ hoặc bắt đầu thay đổi ngoài yêu cầu.
