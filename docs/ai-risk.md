<!-- SPDX-License-Identifier: Apache-2.0 -->
# Đánh giá rủi ro của trợ lý AI

Trang này đánh giá rủi ro của khung trợ lý và agent lập danh mục ở trang [Trợ lý AI](agent.md). Trang theo bốn chức năng GOVERN, MAP, MEASURE và MANAGE của khung quản lý rủi ro [NIST AI RMF 1.0](https://doi.org/10.6028/NIST.AI.100-1). Trang cũng có các nội dung của báo cáo đánh giá tác động ở khoản 3 Điều 27 Luật Trí tuệ nhân tạo: xác định rủi ro, biện pháp kiểm soát và bảo đảm khả năng giám sát, can thiệp của con người. Cơ quan cài đặt ứng dụng có thể dùng trang này khi lập báo cáo của mình.

## Phạm vi sử dụng

| Nội dung | Khung trợ lý | Agent lập danh mục |
|---|---|---|
| Mục đích | Giải thích điểm tháng và công việc của chính người hỏi | Lập bản nháp danh mục sản phẩm từ sổ đăng ký văn bản đi |
| Người dùng | Mọi người dùng có role của ứng dụng | Tổ chức cán bộ |
| Người bị ảnh hưởng | Người hỏi | Mọi công chức, vì danh mục quyết định hệ số của công việc |
| Dữ liệu đọc | Dữ liệu người hỏi được xem theo RLS, qua công cụ chỉ đọc | Ký hiệu, trích yếu của sổ và danh mục năm trước |
| Dữ liệu ghi | Không có | Một đề xuất nháp trong bảng `agent_proposals` |

AI không được dùng để chấm điểm, xếp loại hay ra quyết định về công chức. Câu lệnh hệ thống cấm nhận xét tính cách, thái độ, tâm lý hay đời sống của người khác và cấm đề xuất xếp loại.

## Giám sát và can thiệp của con người

Theo mục MAP 3.5 của NIST AI RMF và khoản 2 Điều 27 Luật Trí tuệ nhân tạo, người dùng giữ quyền quyết định:

- Điểm tháng được tính bằng các hàm SQL theo Nghị định 335/2025/NĐ-CP. Câu trả lời của trợ lý chỉ để tham khảo. Khung trợ lý ghi "AI có thể mắc lỗi, hãy đối chiếu lại các thông tin quan trọng" và liệt kê các nguồn đã tra.
- Đề xuất danh mục chỉ vào danh mục nháp khi tổ chức cán bộ bấm "Đưa vào danh mục nháp". Tổ chức cán bộ sửa danh mục rồi trình. Người đứng đầu cơ quan quản lý phê duyệt hoặc trả lại theo khoản 2 Điều 13 Nghị định 335/2025/NĐ-CP.
- Tổ chức cán bộ và lãnh đạo tắt trợ lý cho cả cơ quan trên trang "Giám sát trợ lý AI". Quản trị viên chặn hẳn ở máy chủ bằng cách xóa khóa `KPI_AI_KEY`. Đây là cơ chế ở mục MANAGE 2.4.
- Công chức không đồng ý với kết quả tháng thì gửi kiến nghị theo Điều 22 Nghị định 335/2025/NĐ-CP. Đây là kênh phản hồi của người bị ảnh hưởng ở mục MEASURE 3.3.

## Rủi ro và biện pháp kiểm soát

| Rủi ro | Biện pháp | Kiểm thử |
|---|---|---|
| Trợ lý trả lời sai hoặc tự đặt ra số liệu | Số liệu chỉ lấy từ công cụ. Câu lệnh yêu cầu ghi số của công việc, lý do và số điểm mất để người hỏi đối chiếu với bảng điểm | `tests/agent.test.ts` |
| Họ tên công chức bị gửi ra ngoài | Trình duyệt đổi họ tên trong danh bạ thành mã `CC-<số>` và che họ tên sau "ông", "bà", "anh", "chị", "đồng chí" | `tests/agent.test.ts`, `tests/sample-register.test.ts` |
| Nhà cung cấp lưu hoặc dùng dữ liệu để huấn luyện | Mọi lời gọi có `data_collection: "deny"` và `zdr: true`. Không nhận model `:free`. Cài đặt Privacy của tài khoản OpenRouter là lớp chặn thứ hai | `tests/agent.test.ts`, `tests/agent-data.test.ts` |
| Trợ lý xem dữ liệu vượt quyền | Trợ lý dùng access token của người hỏi và chịu RLS. Công cụ chỉ gửi lời gọi GET tới danh sách bảng, cột cho phép | `tests/integration/assistant.test.ts` |
| AI ghi sai vào dữ liệu | Không có công cụ ghi, trừ lưu đề xuất danh mục. Đề xuất được kiểm tra rồi mới lưu, và chỉ người dùng đưa được đề xuất vào danh mục nháp | `tests/agent-catalog.test.ts`, `tests/agent-data.test.ts` |
| Dữ liệu chứa câu lệnh lừa agent làm việc khác | Agent chỉ có quyền của người hỏi và chỉ có công cụ đọc. Câu trả lời được hiện dưới dạng chữ, không chạy mã | `tests/integration/assistant.test.ts` |
| Service AI chậm, lỗi hoặc hết tiền | Ứng dụng chạy đủ khi không có AI. Giao diện báo lỗi bằng câu tiếng Việt. Mỗi người dùng gọi tối đa 30 lần mỗi phút | `tests/integration/assistant.test.ts` |
| Chi phí tăng bất thường | Bảng `agent_calls` ghi số token và chi phí của từng lời gọi. Trang giám sát cộng chi phí theo tháng | `tests/agent-data.test.ts` |
| Hành vi của model đổi khi nhà cung cấp cập nhật | Model mặc định có tên kèm ngày phát hành, nên không tự đổi sang bản mới. Mỗi lần đổi model được ghi người đổi và audit log | `tests/agent-data.test.ts` |

## Quản trị

- Chỉ tổ chức cán bộ và lãnh đạo bật, tắt trợ lý và đổi model. Mỗi lần đổi được ghi audit log.
- Bảng `agent_calls` chỉ cho thêm dòng. Bảng này theo dõi việc dùng AI theo thời gian như nhóm MEASURE 3. Nội dung câu hỏi và câu trả lời không được lưu.
- Các văn bản pháp luật liên quan được trình bày ở trang [Căn cứ pháp lý](legal-basis.md), như mục GOVERN 1.1.
- Câu lệnh hệ thống, danh sách công cụ và danh sách bảng cho phép nằm trong repo. Mỗi thay đổi đi qua pull request và unit test.

## Rủi ro còn lại

- Trợ lý có thể giải thích sai dù số liệu đúng. Người hỏi đối chiếu với bảng điểm từng công việc.
- Họ tên viết không kèm "ông", "bà", "anh", "chị", "đồng chí" và không có trong danh bạ thì không được che. Tổ chức cán bộ xem lại sổ trước khi gửi.
- Mã `CC-<số>` vẫn là dữ liệu cá nhân, vì ứng dụng giữ bảng đổi mã. Nghĩa vụ của cơ quan khi gửi dữ liệu ra nước ngoài được trình bày ở trang [Căn cứ pháp lý](legal-basis.md).
- Lõi không đọc công tắc tắt trợ lý. Người có access token vẫn gọi được service `ai` cho tới khi khóa bị xóa khỏi máy chủ.
