# Kế hoạch tổng thể AWA Next

Trạng thái: bản kế hoạch khởi tạo 2026-11-29; chưa phải đặc tả đã được nghiệm thu. Nguồn trạng thái thực tế: [PROGRESS.md](PROGRESS.md); log và bằng chứng: [SESSION_LOG.md](SESSION_LOG.md). Chi tiết theo chức năng: [BUSINESS_INVENTORY.md](BUSINESS_INVENTORY.md). Quy tắc coding: [CODING_RULES.md](CODING_RULES.md).

## 1. Mục tiêu và kết quả mong đợi

Xây backend NestJS/TypeScript mới, PostgreSQL là đích, có thể chuyển từng chức năng từ hệ thống Sails hiện tại; giữ đúng hợp đồng client và nghiệp vụ đã xác nhận, nâng bảo mật, vận hành và khả năng kiểm thử. Kết quả cuối phải được đối chiếu và nghiệm thu trước khi thay thế hệ thống cũ. Không coi việc tạo skeleton là hoàn thành migration.

Đầu ra: source, lockfile và cấu hình build; bản đồ API/nghiệp vụ/routine; đặc tả quyền và dữ liệu; test unit/integration/contract; script migration được kiểm soát; hồ sơ đối soát; giám sát, runbook, backup/restore; hồ sơ UAT, cutover, rollback và chuyển giao vận hành.

## 2. Hiện trạng và giới hạn

- Sails/Node.js, nhiều route/controller/service và SQL/stored procedure; có cả SQL Server và PostgreSQL. `../../awa-be/POSTGRESQL_TODO.md`, `../../awa-be/POSTGRESQL_MIGRATION_PLAN.md`, `../../awa-be/POSTGRESQL_SCHEMA_NOTES.md`, `../../awa-be/MIGRATION_HANDOFF.md` là nguồn lịch sử cần đọc lại, không phải xác nhận production.
- Các nhóm `k01`–`k35` chưa có mapping nghiệp vụ đầy đủ. Nguồn sự thật phải đối chiếu code hiện tại, frontend/client, DB catalog và chủ nghiệp vụ. Kiểm kê theo đường đi request thay vì theo số file.
- Đang có thay đổi chưa commit trong workspace cũ; không ghi đè. Yêu cầu lịch sử tạm hoãn xử lý race condition/constraint/locking ở migration cũ vẫn phải được tôn trọng; không coi là chấp nhận rủi ro khi nghiệm thu mới.
- Thiếu xác nhận phạm vi, số người dùng đồng thời, SLO, ngân sách, deadline, nhân sự, mô hình triển khai, client, backup, identity provider và quy định lưu trữ/audit. Mốc thời gian cần lập sau khảo sát, không suy đoán.

## 3. Kiến trúc đích dự kiến

Modular monolith: HTTP NestJS/Fastify → xác thực/kiểm soát quyền → module nghiệp vụ → adapter PostgreSQL. Worker tách riêng cho công việc dài khi có nhu cầu; hàng đợi và Redis chưa được chọn/triển khai. Modules dự kiến: identity/permission, danh mục, hệ thống, các phân hệ nghiệp vụ, báo cáo. Module không truy cập tùy tiện vào chi tiết module khác; transaction xuyên module phải thiết kế rõ.

Node LTS được hỗ trợ; TypeScript strict; dependency và lockfile được kiểm chứng qua cài đặt và quét. Liveness không chứng minh readiness; chỉ bổ sung readiness có kiểm tra DB khi triển khai DB thật. Không mở API nghiệp vụ công khai mặc định; giới hạn quyền theo vai trò, hành động, đối tượng và đơn vị. Định nghĩa hợp đồng API chuẩn và lớp tương thích cũ; không tự ý đổi response, mã lỗi, phân trang hay giá trị số.

Tầng DB dùng pool có giới hạn, timeout, TLS và đóng kết nối; bind tham số, allowlist identifier; transaction cho từng luồng. Lựa chọn driver/query builder/ORM dựa trên pilot; Khi migrate API, chuyển logic nghiệp vụ của routine sang code AWA Next và dùng SQL có tham số cho thao tác dữ liệu. Không suy đoán signature function/procedure, refcursor hoặc side effect. Mật khẩu dùng IdP hoặc hash thích hợp, có kế hoạch chuyển đổi tài khoản cũ; không copy khóa cũ vào source mới.

### Ranh giới triển khai module

Luồng mặc định: HTTP controller → application service/use case → repository/adapter → PostgreSQL.

- Controller xử lý route, validation giao thức và response tương thích; không chứa SQL hoặc quyết định nghiệp vụ.
- Service tổ chức use case, kiểm tra quyền, chọn transaction và xử lý kết quả/lỗi.
- Repository sở hữu SQL có tham số, mapping kiểu dữ liệu và hợp đồng kết quả. Đối chiếu chữ ký, cursor và tác dụng phụ của routine nguồn khi chuyển logic vào code.
- Thành phần dùng chung chỉ chứa hành vi đã được chứng minh dùng chung như kết nối, transaction, auth, validation và logging an toàn. Giữ quy tắc đặc thù ở module; không tạo `BaseCrudService` hay abstraction chỉ để gom code giống hình thức.

Khi gom logic, đối chiếu `rows`/`rowCount`, lỗi, commit/rollback, precision, NULL, thời gian và filter đơn vị. Ưu tiên tái sử dụng sau khi có ít nhất hai luồng tương đương đã được kiểm tra; tên bảng/cột/sort phải qua allowlist. Tách code hoặc thêm test mock không thay thế kiểm thử PostgreSQL, đối chiếu dữ liệu hay nghiệm thu nghiệp vụ.

## 4. Trình tự và cổng nghiệm thu

| Giai đoạn | Việc cần làm | Đầu ra / điều kiện qua cổng |
|---|---|---|
| 0. Khởi tạo | Xác nhận owner, phạm vi, tiêu chí, repo, runtime; cài và xác minh skeleton | Dự án build/test được; có người chịu trách nhiệm và môi trường phát triển an toàn |
| 1. Khảo sát | Kiểm kê routes, caller FE, quyền, payload, schema, procedure, test, dependency, DB thật và báo cáo; phân loại độ ưu tiên | Bảng từng luồng có nguồn, chủ nghiệp vụ, phụ thuộc và mục chưa rõ; không bỏ sót route đã công bố |
| 2. Thiết kế | ADR cho API compatibility, định danh, phân quyền, DB, decimal, thời gian, audit, lỗi, quan sát, triển khai | Thiết kế được review; các giả định rủi ro cao có phương án kiểm chứng |
| 3. Nền tảng | Config an toàn, validate input, error mapping, log redaction, DB pool, transaction, health, CI/test, secret và TLS | Test nền tảng đạt; test DB thật rollback/commit; review bảo mật |
| 4. Pilot | Chọn một luồng danh mục nhỏ nhưng có đọc/ghi, quyền và audit; dựng hợp đồng và đối soát | End-to-end đạt test, client tương thích, có evidence, owner nghiệm thu |
| 5. Dùng chung | Identity, quyền, danh mục, tham số, tỷ giá; chuyển theo lát cắt API hoàn chỉnh | Mỗi luồng đạt Definition of Done và đối soát dữ liệu đại diện |
| 6. Nghiệp vụ lõi | Kế toán/chứng từ, mua-bán/công nợ/thuế, kho, tài sản, CCDC theo thứ tự phụ thuộc | Test tình huống nghiệp vụ, giao dịch, audit, precision và các điểm đồng thời đã quyết định |
| 7. Báo cáo/batch | Mapping biểu mẫu, filter, quyền, job dài, định dạng, thời gian và lưu trữ | Đối chiếu số liệu/nội dung và hiệu năng với dữ liệu đại diện |
| 8. Tích hợp và phi chức năng | Contract frontend, bảo mật, load/soak, quan sát, backup và khôi phục | Đạt mục tiêu định lượng được chủ dự án phê duyệt; khắc phục lỗi nghiêm trọng |
| 9. UAT và chuyển đổi | Diễn tập cutover, phân quyền, kiểm đếm dữ liệu, chuyển traffic từng phần | Có xác nhận UAT, runbook, thời điểm chốt, điều kiện go/no-go và diễn tập rollback |
| 10. Vận hành | Theo dõi tăng cường, xử lý sự cố, đối soát định kỳ, chuyển giao | SLO/alert, backup/restore, owner và lịch bảo trì rõ; chỉ ngừng hệ thống cũ sau nghiệm thu |

Các giai đoạn có thể chồng lấn nếu ranh giới và phụ thuộc được kiểm soát; mỗi luồng cần hoàn tất đầu-cuối trước khi bật cho người dùng. Không đặt ngày hay % giả. Sau khảo sát, ước lượng theo số luồng và độ khó rồi bổ sung milestone, owner, ngày dự kiến và mức tin cậy vào bảng tiến độ.

## 5. Kế hoạch khảo sát A–Z theo một luồng

1. Thu thập request/response đã ẩn dữ liệu, caller và tần suất sử dụng; xác định user, vai trò, đơn vị, workflow và điều kiện bắt đầu/kết thúc.
2. Lần theo route → policy → controller → service → SQL/routine → bảng/view; liệt kê phụ thuộc, hàm được gọi và các tác động phụ. Lập catalog input/output/error, loại, NULL, số, ngày, timezone, sort/filter/page.
3. Xác minh dữ liệu: nguồn nào ghi/đọc; mapping SQL Server/PostgreSQL, schema, signature/overload/cursor, số dòng và audit; định nghĩa ownership cho giai đoạn chạy song song.
4. Viết use case thành công/thất bại, phân quyền chéo đơn vị, dữ liệu biên, xung đột và rollback. Chọn tập dữ liệu đại diện đã khử nhạy cảm và chủ nghiệp vụ duyệt kỳ vọng.
5. Thiết kế API tương thích, module, transaction, SQL parameter, mức log, timeout và phương án giám sát; ghi ADR nếu quyết định ảnh hưởng rộng.
6. Viết code và test; so sánh API, kết quả DB và báo cáo với nguồn được xác nhận; lưu sai lệch và cách xử lý.
7. Review, nghiệm thu, triển khai có kiểm soát, giám sát và cập nhật tiến độ/log. Không bật luồng chưa có nguồn ghi duy nhất hoặc kế hoạch rollback.

## 6. Chuyển đổi dữ liệu và cutover

- Xác định system-of-record cho từng nghiệp vụ, khóa dữ liệu, mapping version và trách nhiệm duy nhất đối với mọi thao tác ghi. Không ghi song song hai DB nếu chưa có thiết kế đồng bộ/idempotency/đối soát được kiểm chứng.
- Chạy migration schema/data trên môi trường riêng, có bản backup có thể khôi phục; kiểm tra số lượng, trùng, mồ côi, tổng tiền, tồn, precision, timezone, Unicode và các dữ liệu bị loại.
- Tập dượt trên bản dữ liệu đại diện: ghi thời gian sao chép, khóa ghi, kiểm đếm, xác minh, chuyển traffic; xác định thời điểm đóng băng, người quyết định và điều kiện hủy.
- Rollback phải xử lý rõ dữ liệu phát sinh sau cutover, không chỉ đổi route về backend cũ. Chỉ thực hiện chuyển đổi/ghi production khi có yêu cầu và quyền phù hợp.

## 7. Kiểm thử và vận hành

Unit: quy tắc, validation và lỗi. Integration: PostgreSQL thực, routine, commit/rollback, audit, timeout. Contract: route, method, header, lỗi, dữ liệu và FE. Security: auth, permission/IDOR, SQL injection, log secrets, rate limiting. Nghiệp vụ: bộ dữ liệu được duyệt và đối soát sổ/báo cáo. Concurrency: đánh giá theo ràng buộc hiện tại, không sửa khóa/schema khi chưa được chỉ đạo; test và rủi ro phải được quyết định trước production. Performance: xác định workload, đồng thời, p95/p99, thông lượng, lỗi và DB pool; đo baseline và soak. Recovery: backup/restore và cutover rehearsal.

Thiết lập metrics request/error/latency, pool, query, event-loop, job, CPU/RAM và log không nhạy cảm; trace có giới hạn dữ liệu. Xác định SLO, alert, on-call, retention, runbook, RPO/RTO sau khi chủ hệ thống cung cấp yêu cầu. Không coi `/health/live` là DB readiness.

## 8. Quyết định cần làm rõ

- Owner nghiệp vụ từng module, danh mục chức năng cần giữ/bỏ, client đang dùng và API breaking changes có được chấp nhận không.
- Database chính và môi trường migration/test, dữ liệu mẫu, tính sẵn có procedure, phạm vi quyền và cách đối soát.
- Người dùng/đơn vị, phương án IdP, MFA, chính sách phiên và kế hoạch chuyển mật khẩu.
- Ưu tiên module, thời điểm mong muốn, nhân sự, chi phí, phạm vi production, tải và mục tiêu SLA/SLO.
- Quy tắc tiền/ngày, audit, lưu trữ, backup, khôi phục, xử lý race condition và yêu cầu pháp lý phù hợp.

## 9. Tài liệu tham khảo

- [NestJS first steps](https://docs.nestjs.com/first-steps), [NestJS releases](https://github.com/nestjs/nest/releases): yêu cầu runtime và phiên bản.
- [Node.js releases](https://nodejs.org/en/about/previous-releases); [PostgreSQL versioning](https://www.postgresql.org/support/versioning/).
- Các nguồn về coding/security được lựa chọn ở [CODING_RULES.md](CODING_RULES.md).
