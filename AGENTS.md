# Hướng dẫn bổ sung cho AWA Next

Làm theo chỉ dẫn người dùng và quy định cấp cao hơn. Đây là dự án mới cạnh backend cũ `../awa-be`; không reset hoặc ghi đè thay đổi sẵn có. Chỉ dẫn trong `../awa-be/AGENTS.md` áp dụng cho repository đó khi làm việc ở đó.

## Khởi đầu mỗi session

1. Đọc `docs/PROGRESS.md`, phần mới nhất của `docs/SESSION_LOG.md`, `docs/WORKFLOW.md`, `docs/CODING_RULES.md`, rồi các mục liên quan trong `docs/MASTER_PLAN.md` và `docs/BUSINESS_INVENTORY.md`.
2. Kiểm tra `git status --short`, các thay đổi và test liên quan. Xem `../awa-be/POSTGRESQL_TODO.md`, `../awa-be/POSTGRESQL_SCHEMA_NOTES.md`, `../awa-be/MIGRATION_HANDOFF.md` khi đụng migration hoặc dữ liệu.
3. Chỉ đánh dấu hoàn tất khi có bằng chứng; không suy đoán quy tắc nghiệp vụ từ tên module hoặc coi test mock là kiểm thử DB thật.
4. Trước khi kết thúc, cập nhật bảng tiến độ, nhật ký và bước tiếp theo cụ thể; ghi file, lệnh, kết quả, hạn chế và quyết định còn chờ. Không ghi secrets, token hoặc dữ liệu thật nhạy cảm.
5. Sau mỗi request của người dùng, trước khi kết thúc lượt đó, gửi báo cáo rõ kết quả/yêu cầu đã xử lý, file hoặc phạm vi thay đổi, kiểm thử và kết quả, giới hạn/chặn còn lại. Luôn nêu 1–3 việc tiếp theo cụ thể, ưu tiên theo tiến độ hiện tại; nếu không còn việc thì nói rõ. Với request nhiều phần, báo trạng thái từng phần và không gọi phần bị chặn là hoàn tất.

## OpenSpec cho migration

- Với thay đổi API/nghiệp vụ có implementation, dùng OpenSpec theo vòng đời explore → propose/review → apply → verify → archive. Không cần tạo change cho câu hỏi trạng thái hoặc chỉnh sửa tài liệu thuần túy.
- Mỗi change chỉ bao phủ một lát cắt có thể kiểm chứng; không tạo hồ sơ hồi tố cho toàn bộ backlog. Đọc nguồn legacy và code hiện tại trước khi viết spec; ghi rõ bằng chứng, giả định, blocker và khác biệt contract.
- `openspec/config.yaml` bổ sung hướng dẫn OpenSpec; các quy tắc bảo mật/nghiệp vụ trong file này và `docs/CODING_RULES.md` vẫn có hiệu lực.
- OpenSpec archive không đồng nghĩa nghiệm thu nghiệp vụ. Chỉ kết luận parity/acceptance khi đã có bằng chứng phù hợp; test mock hoặc synthetic không thay thế đối soát dữ liệu và xác nhận owner.
- Giữ `docs/PROGRESS.md` làm trạng thái toàn dự án và `docs/SESSION_LOG.md` làm nhật ký bằng chứng; không thay thế chúng bằng checklist của một change.

## Ranh giới an toàn

Không thay đổi schema/dữ liệu production, deploy hoặc thao tác phá hủy khi chưa được yêu cầu và có quyền thích hợp. Giữ hợp đồng API cũ trừ khi cần sửa lỗi đã được chứng minh; khi sửa phải nêu rõ khác biệt và tác động tới client. Các test ghi database phải dùng môi trường, quyền và dữ liệu phù hợp; không dựa vào quyền đối với `csfa` để giả định được phép thao tác mọi database.

Yêu cầu lịch sử đang tạm hoãn thay đổi race condition, constraint và locking trong migration PostgreSQL cũ. Người dùng đã cho phép riêng K020101 nghiên cứu và thử giải pháp đồng thời trên database test; chưa cho phép thay schema production. Với phạm vi khác, chỉ ghi nhận, lên phương án và test không phá hủy khi chưa có chỉ đạo mới. Không coi yêu cầu hoãn đó là chấp nhận rủi ro cho nghiệm thu production.

## Khi chuyển routine vào code

- Khi migrate API từ AWA BE, chuyển logic nghiệp vụ của routine mà API gọi, kể cả routine lồng có tác dụng phụ, vào code AWA Next. Dùng SQL có tham số trong repository cho thao tác dữ liệu và dùng transaction chung cho các bước ghi.

- Trước khi implement từng routine hoặc nhóm routine liên quan, giải thích cho người dùng logic đã xác minh: mục đích, đầu vào/đầu ra, các bước, điều kiện, dữ liệu bị đọc/ghi, transaction, routine lồng và tác dụng phụ. Nêu rõ điểm chưa xác định; có thể tiếp tục sau khi giải thích, không tự tạo bước chờ phê duyệt.
- Cảnh báo người dùng ngay khi phát hiện logic có vẻ sai, lỗi thực thi, lỗi bị bắt hoặc che khuất, rollback không đầy đủ hay rủi ro sai dữ liệu. Nêu điều kiện xảy ra, tác động, bằng chứng và cách xử lý; phân biệt hành vi gốc, thay đổi đề xuất và phần chưa xác minh. Không âm thầm sao chép hoặc thay đổi hành vi lỗi.
- Ưu tiên hiệu năng ngay khi thiết kế: xem xét số lượt truy cập DB, truy vấn theo tập hợp, lượng dữ liệu, index hiện có, bộ nhớ và transaction. Đo hoặc so sánh truy vấn/plan và thời gian trên dữ liệu thử đại diện khi có thể; ghi điều kiện, kết quả và giới hạn. Không hy sinh tính đúng đắn, bảo mật, hợp đồng nghiệp vụ hoặc tự ý thay schema/locking để tối ưu; không khẳng định nhanh hơn khi chưa đo.

## Khi migrate code và API từ awa-be

- Trước khi implement, giải thích cho người dùng luồng code cũ đã kiểm chứng: route, caller, validation, quyền, nghiệp vụ, DB/routine, transaction, audit và kết quả/lỗi; nêu điểm chưa rõ và tác động có thể có tới client. Áp dụng cùng yêu cầu giải thích và cảnh báo như khi chuyển routine, không tự tạo bước chờ phê duyệt.
- Chủ động đề xuất và thực hiện tối ưu, refactor phù hợp phạm vi: loại truy vấn lặp/N+1, giảm dữ liệu và lượt đi DB không cần thiết, gom xử lý theo tập hợp, tách trách nhiệm và tái sử dụng logic đã được kiểm chứng. Chỉ thêm abstraction hoặc dependency khi thực sự cần; đo và so sánh trên môi trường thử phù hợp khi có thể, không tuyên bố cải thiện khi chưa có số liệu.
- Không sao chép lỗi đã xác định của API cũ. Cảnh báo sớm nguyên nhân, tác động, bằng chứng và cách sửa; sửa trong phạm vi migration, thêm test tái hiện lỗi và xác minh hành vi đúng. Ghi rõ thay đổi contract hoặc kết quả và ảnh hưởng tới client. Phân biệt lỗi đã chứng minh với quy tắc nghiệp vụ chưa rõ; không tự đoán hoặc âm thầm thay đổi hành vi chưa xác minh.
