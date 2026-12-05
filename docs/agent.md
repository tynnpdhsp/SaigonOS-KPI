<!-- SPDX-License-Identifier: Apache-2.0 -->
# Trợ lý AI

Ứng dụng có hai chức năng dùng AI. Khung trợ lý trả lời câu hỏi về công việc và điểm của người hỏi. Agent lập danh mục sản phẩm nháp từ sổ đăng ký văn bản đi. Hai chức năng này là phần thêm. Khi máy chủ chưa có khóa của service AI hoặc khi trợ lý bị tắt, các chức năng khác của ứng dụng vẫn chạy đủ.

AI không chấm điểm, không xếp loại và không ghi vào bảng điểm. Điểm được tính bằng các hàm SQL theo Nghị định 335/2025/NĐ-CP. Rủi ro và các biện pháp kiểm soát được trình bày ở trang [Đánh giá rủi ro của trợ lý AI](ai-risk.md).

## Cài đặt khóa

Bản khai báo `saigonos-app.json` khai service `ai` theo trang [Gọi service bên ngoài](https://github.com/tynnpdhsp/SaigonOS/blob/main/docs/apps/external-services.md) của SaigonOS:

| Trường | Giá trị |
|---|---|
| `url` | `https://openrouter.ai/api/v1` |
| `key` | `KPI_AI_KEY` |
| `calls` | `POST /chat/completions` và `GET /key` |
| `limit` | 30 lời gọi mỗi phút cho mỗi người dùng |

Để bật AI, tạo khóa API trên OpenRouter, ghi khóa vào dòng `KPI_AI_KEY` của file `.env` trên máy chủ rồi chạy `saigonos up`. Lõi gắn khóa vào lời gọi trước khi chuyển đi, nên trình duyệt không thấy khóa. Trong trang Privacy của tài khoản OpenRouter, nên tắt mọi nhà cung cấp có thể lưu dữ liệu hoặc dùng dữ liệu để huấn luyện. Cài đặt này là lớp chặn thứ hai, sau các tham số ở mục [Dữ liệu gửi tới service AI](#dữ-liệu-gửi-tới-service-ai).

Trang "Giám sát trợ lý AI" dành cho tổ chức cán bộ và lãnh đạo. Trang này có công tắc bật, tắt trợ lý cho cả cơ quan và ô chọn model. Model mặc định là `deepseek/deepseek-v4.1-flash-1017`. Ứng dụng không nhận model miễn phí có đuôi `:free`, vì nhà cung cấp các model này có thể lưu dữ liệu để huấn luyện.

## Khung trợ lý

Mọi người dùng mở khung trợ lý bằng nút "Trợ lý" trên thanh trên cùng. Trợ lý chạy trong trình duyệt. Trợ lý gọi API của ứng dụng bằng access token của người hỏi, nên chỉ thấy dữ liệu mà người hỏi được xem theo Row-Level Security (RLS).

Trợ lý có các công cụ chỉ đọc sau:

| Công cụ | Dữ liệu đọc được |
|---|---|
| `cac_ky_danh_gia` | Các kỳ đánh giá, ngày bắt đầu, ngày kết thúc và trạng thái |
| `diem_thang` | Điểm tháng của chính người hỏi. Tháng đã khóa lấy kết quả chính thức, tháng đang mở lấy điểm tạm tính |
| `bang_diem_cong_viec` | Bảng điểm từng công việc trong tháng của chính người hỏi |
| `danh_muc_san_pham` | Danh mục sản phẩm đã được phê duyệt của một năm |
| `truy_van` | Truy vấn chỉ đọc, tối đa 50 dòng, trên danh sách bảng và cột được cho phép trong file [tools.ts](../web/src/agent/tools.ts) |

Danh sách bảng của `truy_van` không có họ tên, email, phiếu tháng, kiến nghị, file và số liệu dùng trợ lý AI. Trợ lý không có công cụ ghi dữ liệu. Mỗi câu hỏi được gọi model tối đa 6 lần.

Cuộc trò chuyện chỉ được giữ trong trang đang mở. Mỗi câu hỏi gửi kèm tối đa 20 tin trước đó. Máy chủ không lưu câu hỏi và câu trả lời. Câu lệnh hệ thống của trợ lý nằm trong file [assistant.md](../web/src/agent/prompts/assistant.md).

## Lập danh mục nháp bằng agent

Tổ chức cán bộ mở một danh mục nháp, bấm "Lập nháp bằng agent" rồi chọn file Excel của sổ đăng ký văn bản đi trong 12 tháng. File theo mẫu ở mục I Phụ lục IV Nghị định 30/2020/NĐ-CP, gồm 10 cột. Trình duyệt chỉ đọc ký hiệu văn bản đã bỏ số và cột tên loại, trích yếu. Cột người ký, nơi nhận và bản lưu không được gửi đi.

Agent gom văn bản theo nhiệm vụ và sản phẩm đầu ra, chia nhóm và chấm 4 tiêu chí theo mục III.4 Chương II và Phụ lục IV của sổ tay hướng dẫn của Bộ Nội vụ. Agent có thể tra danh mục đã phê duyệt của năm trước. Trình duyệt cộng 4 tiêu chí thành điểm rồi kiểm tra đề xuất:

- Mỗi văn bản của sổ thuộc đúng một sản phẩm.
- Điểm của mỗi tiêu chí nằm trong khoảng của nhóm. Ví dụ, nhóm 1 từ 1 đến 3 điểm, nhóm 2 từ 8 đến 25 điểm.
- Có đúng một sản phẩm chuẩn, và không sản phẩm nào có hệ số nhỏ hơn 0,1.

Đề xuất sai được trả lại cho agent kèm danh sách lỗi để agent sửa. Mỗi lần lập nháp, agent được gọi model tối đa 10 lần. Hết 10 lần mà chưa có đề xuất đạt kiểm tra thì giao diện báo lỗi, tổ chức cán bộ bấm Lập đề xuất để chạy lại. Đề xuất đúng được lưu vào bảng `agent_proposals` và được ghi audit log. Chỉ tổ chức cán bộ xem được bảng này. Tần suất của mỗi sản phẩm được tính từ số văn bản của sổ, theo mục 3.5 Phụ lục IV của sổ tay.

Tổ chức cán bộ xem đề xuất rồi bấm "Đưa vào danh mục nháp". Hàm `apply_catalog_proposal` gọi hàm `import_catalog`, nên mọi kiểm tra của việc nhập danh mục vẫn được chạy. Mỗi đề xuất chỉ được đưa vào một lần. Sau đó, tổ chức cán bộ sửa danh mục nháp, trình và chờ phê duyệt như ở trang [Danh mục sản phẩm](catalog.md). Câu lệnh hệ thống của agent nằm trong file [catalog.md](../web/src/agent/prompts/catalog.md).

File `scripts/sample/files/so-dang-ky-van-ban-di.xlsx` của [dữ liệu mẫu](sample-data.md#sổ-đăng-ký-văn-bản-đi) dùng để thử chức năng này.

## Dữ liệu gửi tới service AI

Trước khi gửi, trình duyệt đổi họ tên của công chức trong danh bạ của cơ quan thành mã `CC-<số>`. Họ tên đứng sau các từ "ông", "bà", "anh", "chị", "đồng chí" được đổi thành `[họ tên]`. Khi hiện câu trả lời, trình duyệt đổi mã trở lại thành họ tên. Ứng dụng giữ bảng đổi mã, nên dữ liệu sau khi đổi mã vẫn là dữ liệu cá nhân, như ở trang [Căn cứ pháp lý](legal-basis.md).

Mọi lời gọi tới OpenRouter có các tham số sau:

| Tham số | Ý nghĩa |
|---|---|
| `provider.data_collection: "deny"` | Chỉ chuyển tới nhà cung cấp không lưu và không dùng dữ liệu để huấn luyện |
| `provider.zdr: true` | Chỉ chuyển tới endpoint không lưu dữ liệu |
| `provider.require_parameters: true` | Chỉ chuyển tới nhà cung cấp hỗ trợ đủ các tham số của lời gọi |
| `reasoning.enabled: false` | Tắt phần suy luận của model để trả lời nhanh hơn |

Lõi không lưu nội dung lời gọi. Mỗi lời gọi có một dòng trong bảng `core.external_calls` của lõi.

## Giám sát và tắt trợ lý

Mỗi lần gọi model, trình duyệt ghi một dòng vào bảng `agent_calls`. Dòng này ghi thời điểm, người gọi, chức năng, model, nhà cung cấp, số token, chi phí, thời gian, các công cụ đã dùng và kết quả. Bảng chỉ cho thêm dòng, không cho sửa hay xóa. Mỗi người xem được các dòng của mình. Tổ chức cán bộ và lãnh đạo xem mọi dòng ở trang "Giám sát trợ lý AI", cùng số lời gọi, số token, chi phí và số lời gọi lỗi trong tháng.

Công tắc trên trang này tắt mọi nút AI cho cả cơ quan. Lõi không đọc công tắc này. Để chặn hẳn ở máy chủ, xóa dòng `KPI_AI_KEY` trong file `.env` rồi chạy `saigonos up`. Khi đó mọi lời gọi tới service `ai` nhận mã 503, và giao diện báo máy chủ chưa có khóa.
