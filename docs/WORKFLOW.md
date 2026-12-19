# Quy trình session và nghiệm thu

## Bắt đầu session

1. Đọc `../AGENTS.md` của AWA Next, `PROGRESS.md`, mục mới nhất của `SESSION_LOG.md`; đọc kế hoạch và nghiệp vụ liên quan. Kiểm tra các chỉ dẫn áp dụng, trạng thái Git và thay đổi chưa commit.
2. Chọn đầu việc ưu tiên, xác định phạm vi và các phụ thuộc/caller. Nếu có bất đồng giữa tài liệu với trạng thái thực tế, xác minh code và cập nhật tài liệu; không xóa lịch sử để che sai khác.
3. Không ghi secrets hoặc dữ liệu nhạy cảm vào tài liệu, fixture, log hay câu trả lời. Môi trường ghi DB phải được xác nhận và có quyền phù hợp.

## Thực hiện mỗi chức năng

Với thay đổi API/nghiệp vụ có implementation, dùng OpenSpec theo vòng đời explore → propose/review → apply → verify → archive. Mỗi change nên tương ứng một lát cắt có thể kiểm chứng; không tạo hồ sơ hồi tố cho toàn bộ backlog. Quy tắc dự án nằm trong `openspec/config.yaml`.

Trong artifacts, ghi route/method, caller, xác thực/quyền, input/output/error, service, SQL/routine, DB, audit, side effects, test hiện có và tác động API/FE. Phân biệt dữ kiện đã xác minh với giả định; ghi tình huống biên, blocker và quyết định cần owner xác nhận. Không implement nếu thiếu nguồn làm thay đổi nghiệp vụ hoặc contract.

Design/tasks phải nêu rõ transaction và nguồn DB, parameter binding, precision/scale, thời gian/NULL, filter/phạm vi đơn vị, audit, xử lý lỗi và kiểm thử cần chạy. Với luồng ghi, kiểm thử mock không thay thế integration DB cho commit/rollback; đối soát dữ liệu và API contract/quyền theo mức rủi ro. Ghi lệnh, môi trường, kết quả, fixture và hạn chế; không dùng dữ liệu production, không coi EXPLAIN là đối soát hay benchmark.

Chỉ hoàn tất tasks khi có bằng chứng thực hiện; chỉ kết luận nghiệm thu nghiệp vụ khi có đối soát phù hợp và xác nhận của owner. OpenSpec archive không thay thế Definition of Done bên dưới, cũng không tự chứng minh parity hoặc production readiness.

## Definition of Done theo luồng

- Có mapping route/caller/contract, quy tắc nghiệp vụ, quyền và phạm vi đơn vị; mọi khác biệt được phê duyệt và ghi nhận.
- Xử lý input không tin cậy an toàn; không tiết lộ dữ liệu nhạy cảm; audit đạt yêu cầu.
- Nếu có ghi DB: kiểm thử thành công, lỗi, commit, rollback, ảnh hưởng số dòng và tính toàn vẹn; ghi rõ những tình huống đồng thời chưa giải quyết.
- Đối soát đầu ra trên dữ liệu đại diện, bao gồm tiền, ngày, NULL, Unicode và báo cáo khi liên quan; kết quả sai lệch có người xử lý.
- Test tự động phù hợp, lint/typecheck/build, review bảo mật, quan sát và tài liệu được cập nhật. Các điểm không chạy được phải ghi rõ và chưa đánh dấu đạt.

## Kết thúc session

Sau mỗi request của người dùng, kể cả request chỉ hỏi trạng thái hoặc thay đổi tài liệu, báo cáo kết quả trước khi kết thúc lượt. Nêu rõ việc đã làm, file/phạm vi ảnh hưởng, kiểm thử và kết quả, phần chưa xác minh hoặc bị chặn; kết thúc bằng 1–3 việc tiếp theo cụ thể và ưu tiên. Với request nhiều phần, nêu trạng thái từng phần; không mô tả phần chưa kiểm thử/nghiệm thu là hoàn tất.

Cập nhật `PROGRESS.md`: trạng thái, bằng chứng, rủi ro, quyết định chờ và 1–3 bước tiếp theo. Thêm đầu mục mới ở `SESSION_LOG.md`: ngày, mục tiêu, file, hành động, lệnh/kết quả, chưa kiểm thử, hạn chế, bước tiếp. Khi một module đã có nhiều bằng chứng, tạo tài liệu riêng và liên kết trong bảng tiến độ; giữ log ngắn, truy xuất được. Không đánh dấu % tùy ý.

Mẫu log:

```text
## YYYY-MM-DD — Tên công việc
- Mục tiêu / phạm vi:
- Thay đổi / đường dẫn:
- Kiểm thử / kết quả / môi trường:
- Chưa kiểm thử / rủi ro:
- Quyết định hoặc input còn chờ:
- Bước tiếp theo:
```
