<!-- SPDX-License-Identifier: Apache-2.0 -->
# Nhật ký thay đổi

File này ghi lại các thay đổi đáng chú ý của SaigonOS KPI. Cách ghi tuân theo [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Số phiên bản tuân theo [Semantic Versioning](https://semver.org/lang/vi/).

Mục "Chưa phát hành" ghi các thay đổi đã có trên `main` nhưng chưa có trong release nào.

## [Chưa phát hành]

## [1.2.1] - 2026-12-06

### Sửa lỗi

- Hoa văn trống đồng ở trang mở đầu xoay ngược chiều kim đồng hồ, cùng chiều các hình người, chim và hươu trên mặt trống. Trước đây hoa văn xoay theo chiều kim đồng hồ nên chim trông như bay lùi.
- Màn hình chờ khi mở ứng dụng có logo, tên ứng dụng, thanh chạy và dòng "Đang mở ứng dụng…" ở giữa màn hình. Trước đây màn hình chỉ có một dòng chữ ở góc trên bên trái. Máy bật chế độ giảm chuyển động thì thanh không chạy, chỉ mờ rồi đậm lại.

## [1.2.0] - 2026-12-06

### Thêm

- Trang mở đầu hiện ở địa chỉ gốc của ứng dụng khi chưa đăng nhập. Trang ghi tên ứng dụng và câu mô tả, có ảnh giao diện trên laptop và trên điện thoại. Nền có hoa văn mặt trống đồng xoay chậm. Nút Đăng nhập mở trang đăng nhập dùng chung.
- Trang hướng dẫn sử dụng trong ứng dụng tại `/apps/kpi/guide`, xem được khi chưa đăng nhập. Nội dung lấy từ `docs/user-guide` lúc build, nên khớp phiên bản đã cài và không cần mạng ra ngoài. Trang mở đầu có liên kết tới trang này. Menu tài khoản có thêm mục Hướng dẫn sử dụng.
- Ảnh `docs/images/social-preview.png` cho phần social preview của repo. Trang của ứng dụng có thẻ meta Open Graph trỏ tới ảnh này trên GitHub theo tag của phiên bản đã cài, nên link gửi qua mạng xã hội và ứng dụng nhắn tin hiện ảnh xem trước.

### Thay đổi

- Giao diện kiểm tra phiên đăng nhập bằng `check-sso` qua iframe ẩn, thay vì chuyển ngay sang trang đăng nhập. Người đã đăng nhập ở ứng dụng khác vào thẳng trang làm việc. Đường dẫn tới một trang cụ thể, ví dụ đường dẫn trong thông báo, vẫn mở thẳng trang đăng nhập. Đăng xuất quay về trang mở đầu.
- Ảnh bìa README là ảnh chụp trang mở đầu.
- Thư viện `marked` 18.4.0 (MIT) đổi hướng dẫn sử dụng từ Markdown sang HTML. Hoa văn trống đồng là bản dẫn xuất từ file của Tom Mai trên Wikimedia Commons, phát hành theo CC0-1.0, đã khai trong `REUSE.toml` và `DEPENDENCIES.md`.

## [1.1.1] - 2026-12-06

### Sửa lỗi

- Danh sách file đã chọn khi báo xong ghi tên file trên một dòng và trạng thái quét mã độc ở dòng dưới. Trước đây, trong khung hẹp, tên file dài bị ngắt thành nhiều dòng ngắn.
- Menu bên trái cuộn được khi dài hơn màn hình. Trước đây, trên màn hình thấp, mục cuối của menu dài, ví dụ menu của tổ chức cán bộ, nằm dưới nút thu gọn menu và không bấm được.
- Agent lập danh mục được gọi model tối đa 10 lần thay vì 6. Hết lượt mà chưa có đề xuất đạt kiểm tra thì giao diện báo lỗi riêng và gợi ý bấm Lập đề xuất để chạy lại, thay cho câu "Hãy hỏi ngắn gọn hơn" của khung trợ lý.

## [1.1.0] - 2026-12-05

### Thêm

- Khung trợ lý AI cho mọi người dùng, mở bằng nút Trợ lý trên thanh trên cùng. Trợ lý trả lời câu hỏi về công việc và điểm của người hỏi bằng các công cụ chỉ đọc, gọi API bằng access token của người hỏi. Họ tên được đổi thành mã trước khi gửi tới service AI.
- Agent lập danh mục sản phẩm nháp từ file Excel sổ đăng ký văn bản đi theo mẫu ở Phụ lục IV Nghị định 30/2020/NĐ-CP. Trình duyệt kiểm tra đề xuất của agent. Tổ chức cán bộ xem lại rồi đưa đề xuất vào danh mục nháp.
- Trang Giám sát trợ lý AI cho tổ chức cán bộ và lãnh đạo. Trang có công tắc tắt trợ lý cho cả cơ quan, ô chọn model và từng lần gọi AI kèm số token, chi phí. Bảng `agent_calls` chỉ cho thêm dòng.
- Bản khai báo khai service `ai` tới OpenRouter với khóa `KPI_AI_KEY`. Mọi lời gọi có `data_collection: "deny"` và `zdr: true`. Ứng dụng không nhận model miễn phí có đuôi `:free`.
- File sổ đăng ký văn bản đi mẫu có 297 văn bản trong 12 tháng ở thư mục `scripts/sample/files`, tạo bằng lệnh `node scripts/sample/register.ts`.
- Trang `docs/agent.md` và `docs/ai-risk.md`. Trang `docs/legal-basis.md` thêm Luật Trí tuệ nhân tạo, Luật Bảo vệ dữ liệu cá nhân và ba cách hiểu về trợ lý AI. `ROADMAP.md` thêm MCP, máy chủ AI trong mạng nội bộ và ba việc khác của agent.

### Thay đổi

- Ảnh bìa README và các ảnh hướng dẫn sử dụng có thanh trên cùng được chụp lại với nút Trợ lý. Hướng dẫn sử dụng ghi nút này ở phần giao diện chung.

### Sửa lỗi

- Tên công việc trải hết chiều rộng của cột trên màn hình rộng. Trước đây cột này bị giới hạn 560 px ở 5 bảng.
- Ảnh trang Xếp loại năm của hướng dẫn sử dụng đánh dấu đúng mục Xếp loại năm ở nhóm Tổng hợp. Trước đây dấu số 1 chỉ vào mục Xếp loại năm của tôi.

## [1.0.1] - 2026-12-04

### Sửa lỗi

- Khi giao diện được mở bằng địa chỉ http:// của một máy khác, trang báo rõ phải mở bằng địa chỉ https:// hoặc localhost, thay cho câu "Web Crypto API is not available". Thư viện keycloak-js cần Web Crypto để đăng nhập, và trình duyệt chỉ cung cấp Web Crypto trên HTTPS hoặc localhost.
- README ghi cách mở giao diện từ máy khác: triển khai SaigonOS với HTTPS, hoặc tạo SSH tunnel tới cổng 9080. Bảng lỗi chung của hướng dẫn sử dụng có thêm thông báo mới.

## [1.0.0] - 2026-12-04

### Thêm

- `docs/legal-basis.md` thêm cách hiểu về phông chữ của phiếu PDF. Nghị định 30/2020/NĐ-CP quy định phông Times New Roman, còn phiếu Mẫu số 01 và Mẫu số 02 dùng phông Tinos có cùng độ rộng từng chữ.

### Thay đổi

- Phông Tinos của phiếu PDF được npm tải từ gói `@expo-google-fonts/tinos` khi chạy `npm ci`. Repo và file release không còn chứa file phông. Phiếu in ra không đổi.

## [1.0.0-rc.1] - 2026-12-04

### Thêm

- Hướng dẫn sử dụng cho từng vai trò ở thư mục `docs/user-guide`: công chức, trưởng phòng, tổ chức cán bộ, lãnh đạo và cấp trên. Mỗi trang có mục đích và hạn xử lý, các bước làm trên ảnh màn hình có đánh số và cách xử lý lỗi thường gặp.
- README có ảnh màn hình và mục Kiến trúc. Mục này cho biết mỗi phần của ứng dụng chạy trên thành phần nào của SaigonOS.
- `docs/legal-basis.md` thêm Nghị định 30/2020/NĐ-CP về cách ghi ngày tháng trên phiếu PDF. Trang cũng thêm hai cách hiểu về hệ số của công việc ngoài danh mục và công việc quy đổi theo giờ.

### Thay đổi

- File release chỉ chứa mã nguồn của repo, không kèm giao diện đã build. Trước khi cài đặt, chạy `npm ci` và `npm run build` trong thư mục của ứng dụng như ở README.
- Giao diện gọn hơn. Trang Tổng quan có tiêu đề Tổng quan và một dải số Điểm tạm tính của tôi thay cho vòng đo. Ô số liệu chỉ còn tên, số và ghi chú. Bảng người không còn biểu tượng người. Dòng mô tả cố định dưới tiêu đề trang được bỏ. Mỗi trạng thái chỉ hiện một lần trên trang chi tiết, danh mục và phiếu tháng.
- Các bảng công việc, phiếu, kiến nghị và tiến độ vừa màn hình rộng 1366 px. Hệ số hiện ở dòng dưới tên công việc, số lần làm lại hiện dưới trạng thái. Tên công việc dài xuống tối đa 2 dòng.
- Báo lỗi bằng câu tiếng Việt dễ hiểu. Lỗi mặc định bằng tiếng Anh của PostgreSQL và PostgREST được đổi thành câu tiếng Việt. Các mã 413, 429, 5xx và lỗi do tường lửa chặn cũng có câu báo riêng. Lỗi do ứng dụng ghi bằng tiếng Việt vẫn giữ nguyên văn.
- `DEPENDENCIES.md` ghi thêm công cụ `reuse` 6.3.0. Lệnh `npm run deps -- --check` báo lỗi khi CI hoặc CONTRIBUTING.md cài phiên bản khác.
- CI chạy integration test trên SaigonOS 1.4.2. README yêu cầu SaigonOS 1.4.2 trở lên.

### Sửa lỗi

- Lệnh `npm run sample-data` thử lại lời gọi API file của SaigonOS khi nhận mã 500. Trên máy chủ ít CPU, lõi trả mã này khi không mở kịp kết nối cơ sở dữ liệu trong lúc lệnh in phiếu PDF.
- Trang Xếp loại năm ghi số người khớp với phân trang.
- Trên điện thoại, tiêu đề khung xuống dòng thay vì bị cắt, và ô số liệu không bị chật chữ.
- `DEPENDENCIES.md` ghi mỗi phiên bản thư viện một dòng, kể cả khi npm cài nhiều bản sao của thư viện đó.

## [0.4.0] - 2026-12-03

### Thêm

- Kiến nghị theo Điều 22 Nghị định 335/2025/NĐ-CP. Công chức kiến nghị về kết quả tháng đã khóa và về xếp loại năm đã có quyết định ở trang Kiến nghị của tôi. Người đánh giá giải quyết kiến nghị về tháng, người có thẩm quyền xếp loại giải quyết kiến nghị về năm ở trang Giải quyết kiến nghị. Hạn giải quyết là 07 ngày làm việc kể từ ngày nhận theo giờ máy chủ. Quy trình `kpi.appeal` báo người giải quyết và người đánh giá của họ khi kiến nghị quá hạn.
- Phiên bản kết quả. Kiến nghị được chấp nhận tạo một phiên bản mới kèm lý do, người quyết định và thời điểm quyết định, còn kết quả cũ vẫn được giữ. Mọi số liệu tổng hợp và xếp loại năm dùng phiên bản mới nhất. View `revision_snapshot` đưa phiên bản mới vào hồ dữ liệu theo thời điểm quyết định.
- Xếp loại chất lượng năm theo Điều 21 và Mẫu số 02. Công chức lập phiếu và tự xếp loại ở trang Xếp loại năm của tôi. Tổ chức cán bộ gắn biên bản họp, ý kiến của cấp ủy và đề xuất mức cho nhiều người cùng lúc. Người có thẩm quyền quyết định cho nhiều người hoặc từng người. Mức quyết định phải đúng mức theo điểm, và quyết định xuất sắc vượt tỷ lệ ở khoản 5 Điều 20 bị chặn. Mọi công chức xem được danh sách công khai, danh sách này không có điểm.
- Trang Danh mục sản phẩm. Tổ chức cán bộ lập danh mục, sửa hoặc nhập từ file Excel theo 9 cột của Phụ lục III sổ tay rồi trình. Người đứng đầu cơ quan quản lý phê duyệt hoặc trả lại kèm lý do, theo khoản 2 Điều 13. Trang có file mẫu để tải về.
- Phiếu Mẫu số 01 và Mẫu số 02 dạng PDF, tạo trong trình duyệt bằng `pdfmake` với phông Tinos. Phiếu Mẫu số 01 được in ngay sau khi tổng hợp và khóa kết quả tháng. Phiếu Mẫu số 02 được in khi có quyết định xếp loại. Phiếu được lưu vào kho file của SaigonOS, chỉ công chức và những người có thẩm quyền mở được. Mã băm của file được ghi vào audit log.
- Lệnh `npm run sample-data` tạo thêm kiến nghị ở đủ trạng thái, hồ sơ xếp loại năm ở đủ bước kèm biên bản họp và danh mục năm sau chờ phê duyệt. Lệnh in phiếu PDF của các tháng đã khóa, nên cần chạy `npm ci` trước.

### Thay đổi

- Trang Tổng hợp và khóa kỳ đổi tên thành Tổng hợp và khóa kết quả tháng.
- `ROADMAP.md` thêm quyết định thay thế theo khoản 3 Điều 21 khi phát hiện kết quả xếp loại không chính xác.

### Sửa lỗi

- Chỉ người có thẩm quyền đánh giá, xếp loại giải quyết được kiến nghị, theo Điều 22. Trước đây mọi người có role `kpi.lanh-dao` đều trả lời được.
- Quyết định xếp loại năm cần hồ sơ có biên bản họp và đề xuất của tổ chức cán bộ, theo Điều 21. Trước đây người có thẩm quyền ghi được quyết định khi chưa có đề xuất.

## [0.3.0] - 2026-12-02

### Thêm

- Cơ quan quản lý công chức và role `kpi.cap-tren`, theo điểm a khoản 1 và điểm a khoản 2 Điều 10 Nghị định 335/2025/NĐ-CP. Đơn vị gốc ghi cơ quan quản lý ở cột `managed_by`. Người đứng đầu cơ quan quản lý giao, duyệt công việc, chấm điểm đ, e, trả lại và xác nhận phiếu của người đứng đầu cơ quan. Người này không có phiếu, không được tính điểm và không có trong số liệu của cơ quan. Giao diện của tài khoản này chỉ có trang Công việc đã giao và Phiếu cần xác nhận.
- Dữ liệu mẫu có Ủy ban nhân dân tỉnh X và Chủ tịch, tài khoản `hmdat`. Tháng trước còn công việc và phiếu của Giám đốc chờ Chủ tịch xử lý.

### Thay đổi

- Tổ chức cán bộ không còn ghi thay người đánh giá của người đứng đầu cơ quan, nên không còn trang Công việc đã giao và Phiếu cần xác nhận.
- Bảng điểm tách cột Tổng (100) và cột Mức theo điểm, chữ số của tổng điểm rộng bằng nhau. Trong các khung số liệu, nhãn mức nằm dưới con số. Nền của mọi nhãn đậm hơn, chữ vẫn đạt độ tương phản 4,5:1.

### Sửa lỗi

- Quyết định xếp loại năm chỉ do người có thẩm quyền theo khoản 2 Điều 10 ghi. Người đứng đầu cơ quan quản lý xếp loại người đứng đầu cơ quan, người đứng đầu cơ quan xếp loại những người còn lại. Trước đây mọi người có role `kpi.lanh-dao` đều ghi được, kể cả cấp phó.
- Người đứng đầu cơ quan gửi phiếu tháng thì người đánh giá nhận thông báo. Trước đây không ai nhận, vì người đứng đầu cơ quan chưa có người đánh giá trong ứng dụng.
- Lệnh `npm run sample-data` thử lại khi API Gateway trả mã 502, 504 hoặc mất kết nối, thay vì dừng hẳn.

## [0.2.0] - 2026-12-02

### Thêm

- Giao diện tại địa chỉ `/apps/kpi/`, đăng nhập bằng Keycloak. Trang Tổng quan có số công việc trong tháng, các công việc cần chú ý và điểm tạm tính. Trang Công việc của tôi, Điểm của tôi và, với trưởng phòng, Công việc của phòng lọc được theo kỳ, trạng thái và người, có phân trang và sắp xếp. Bộ lọc nằm trên địa chỉ trang.
- Quy trình `kpi.assignment` cho giao công việc, nộp và duyệt sản phẩm. Trưởng phòng giao công việc theo danh mục, ngoài danh mục hoặc quy đổi theo giờ. Công chức báo xong kèm file đã quét mã độc, hoặc báo không làm được. Trưởng phòng duyệt đạt, yêu cầu làm lại, xác nhận nguyên nhân khách quan, chuyển công việc cho người khác hoặc giữ người làm. Công chức đăng ký công việc phát sinh, công việc chỉ được tính điểm sau khi trưởng phòng chấp nhận.
- Mỗi thao tác được kiểm tra rồi lưu thành bản nháp, sau đó bước máy làm của quy trình mới ghi chính thức theo giờ máy chủ. Kết quả của công việc không sửa thẳng được qua API hay cơ sở dữ liệu. Lịch sử xử lý của từng công việc nằm trong bảng `work_actions`.
- Thông báo trong ứng dụng, tin Telegram và email khi giao công việc, nộp sản phẩm, yêu cầu làm lại, báo không làm được, có đề xuất chờ duyệt, nhắc trước hạn và quá hạn. Tin Telegram chỉ ghi số công việc, không có tên người, tên công việc, điểm hay nhận xét. Danh sách công việc tự cập nhật qua kênh tức thời.
- Trang chi tiết của từng công việc và đề xuất, có lịch sử xử lý và điểm theo các cột (2) đến (14) như Bảng 1 đến Bảng 3 của sổ tay. Trang Điểm của tôi có bảng điểm từng công việc của mỗi kỳ.
- Nhật ký công việc hằng ngày trên trang chi tiết của từng công việc, theo Chương VIII mục 2b của sổ tay. Công chức ghi nội dung và số giờ cho công việc đang làm. Ngày ghi lấy theo giờ máy chủ, tổng một ngày không quá 24 giờ, dòng ghi nhầm xóa được trong ngày. Trưởng phòng thấy nhật ký mới ngay khi công chức ghi.
- Phiên bản cấu hình mới yêu cầu lý do dài ít nhất 50 ký tự. Tài khoản chưa có vai trò trong ứng dụng hoặc chưa gắn với hồ sơ công chức thấy hướng dẫn rõ ràng thay cho mã lỗi.
- Giao diện làm mới token 30 giây một lần. Khi phiên đăng nhập hết hạn hoặc tài khoản bị khóa, giao diện báo rõ rồi đưa người dùng về trang đăng nhập.
- Lệnh `npm run sample-data` tạo thêm lịch sử xử lý của mọi công việc, đề xuất công việc phát sinh, công việc báo không làm được và nhật ký công việc. Mỗi lần nộp của tháng trước và tháng đang làm kèm một file PDF mẫu trình bày theo mẫu của Nghị định 30/2020/NĐ-CP, đã quét mã độc và đã chia sẻ cho người duyệt. Công việc chưa xong và đề xuất chờ duyệt của tháng đang làm có quy trình đang chờ ở đúng bước. Hẹn giờ đã qua lúc chạy lệnh chỉ tạo thông báo trong ứng dụng, không gửi tin Telegram.
- File release chứa thư mục `ui` đã build. Khi cài từ mã nguồn, chạy `npm ci` và `npm run build` trước lệnh `saigonos apply`.
- Phiếu theo dõi, đánh giá hằng tháng theo Mẫu số 01 ở trang Phiếu của tôi. Công chức tự chấm 10 mục tiêu chí chung, ghi ưu điểm, hạn chế, khuyết điểm, lưu bản nháp và gửi phiếu từ ngày cuối của kỳ. Ở trang Phiếu cần xác nhận, người đánh giá ghi ý kiến nhận xét, sửa điểm kèm lý do, chấm điểm đ, e của người đứng đầu và cấp phó, trả lại phiếu hoặc xác nhận sau khi kỳ kết thúc. Phiếu đã xác nhận thì công việc, đề xuất và điểm đ, e của người đó trong kỳ không đổi nữa.
- Trang Tổng hợp và khóa kỳ cho tổ chức cán bộ. Trang liệt kê từng việc còn thiếu trước khi khóa. Khi khóa, ứng dụng lưu điểm và mức tương ứng với điểm của từng công chức rồi báo tổng điểm cho từng người. Kỳ đã khóa không mở lại được. View `period_snapshot` chỉ đưa tháng đã khóa vào hồ dữ liệu của SaigonOS.
- Điểm quý, 6 tháng đầu năm, 6 tháng cuối năm và cả năm từ các tháng đã khóa, ở trang Tổng hợp kết quả và trang Điểm của tôi.
- Trang Bảng điều khiển cho tổ chức cán bộ và lãnh đạo: số công chức, điểm trung bình, tỷ lệ công việc trễ hạn, số người dưới 50 điểm, số người ở từng mức và điểm trung bình của từng phòng theo tháng, lọc theo kỳ, đơn vị và vị trí việc làm. Bảng tự cập nhật khi có điểm mới.
- Trang Theo dõi tiến độ có số công việc đang làm, sắp tới hạn, trễ hạn, chờ duyệt và điểm dự báo của từng người. Người có điểm dự báo dưới 50 và người đánh giá của họ nhận thông báo trong ứng dụng.
- Giám đốc và chuyên viên tổ chức cán bộ giao, duyệt công việc ở trang Công việc đã giao.
- Lệnh `npm run sample-data` tạo thêm phiếu của tháng đang làm ở trạng thái chưa lập, đang soạn và đã ghi đủ. Tháng trước còn công việc và phiếu tháng của Giám đốc chờ xử lý để thử việc chặn rồi khóa kết quả. Một công chức có nguy cơ dưới 50 điểm. Dòng tóm tắt của lệnh ghi các việc còn phải xong trước khi tổng hợp và khóa kết quả tháng trước.

### Thay đổi

- Dữ liệu mẫu có khoảng một phần năm số công việc trễ hạn mỗi tháng, thay cho khoảng ba phần tư. Phần còn lại của mức trừ điểm đến từ làm lại và hoàn thành một phần.
- `ROADMAP.md` thêm việc đánh giá viên chức và đơn vị sự nghiệp công lập theo Nghị định 233/2026/NĐ-CP trong cùng ứng dụng.

## [0.1.0] - 2026-11-29

### Thêm

- Bản khai báo của ứng dụng `kpi` với bốn role `kpi.cong-chuc`, `kpi.truong-phong`, `kpi.to-chuc-can-bo` và `kpi.lanh-dao`.
- Luật truy cập API: chỉ người có role của ứng dụng gọi được API. Chỉ tổ chức cán bộ được tổng hợp và khóa kết quả của kỳ, ghi tháng vắng, căn cứ xếp loại và mức xếp loại của tổ chức. Chỉ lãnh đạo được ghi quyết định xếp loại năm.
- Bảng đơn vị, vị trí việc làm, công chức và phân công cấp phó. Người đánh giá của mỗi công chức được xác định theo Điều 10 Nghị định 335/2025/NĐ-CP.
- Danh mục sản phẩm theo năm với 5 nhóm độ phức tạp, khung điểm và một sản phẩm chuẩn. Hệ số quy đổi bằng điểm của sản phẩm chia điểm của sản phẩm chuẩn, làm tròn một chữ số thập phân. Danh mục đã phê duyệt thì không sửa được.
- Bộ cấu hình mặc định theo Nghị định 335/2025/NĐ-CP. Mỗi lần đổi cấu hình tạo một phiên bản mới.
- Mười tiêu chí chung của Mẫu số 01 và bảng ngày nghỉ, ngày làm bù năm 2026 để đếm ngày làm việc.
- Kỳ theo dõi theo tháng hoặc theo quý. Kỳ tháng 12 tính các việc có hạn tới ngày 15/12, các việc có hạn sau đó tính vào kỳ tháng 1 năm sau.
- Việc được giao giữ hệ số của danh mục đã phê duyệt tại lúc giao, có tỷ trọng cho việc làm chung hoặc kéo dài, và quy đổi theo giờ cho việc bổ trợ. Chỉ người đánh giá của công chức mới giao và duyệt việc.
- Phiếu tháng theo Mẫu số 01: công chức tự chấm 10 tiêu chí chung rồi nộp, người đánh giá trả lại hoặc xác nhận, sửa điểm phải ghi lý do. Phiếu đã xác nhận thì không sửa được.
- Điểm đ, e của lãnh đạo, tháng vắng vì ốm, thai sản hay việc riêng, căn cứ xếp loại không hoàn thành theo khoản 4 Điều 20 và mức xếp loại của tổ chức. Tổ chức cán bộ ghi thay cho người đứng đầu cơ quan, là người do cấp trên đánh giá.
- Tính điểm tháng theo Điều 14 đến 17 và Bảng 1 đến 3 của sổ tay: số lượng, chất lượng, tiến độ, điểm d, đ, e của lãnh đạo, điểm kết quả tối đa 70 và điểm tháng. Lãnh đạo được tính sau những người thuộc phạm vi của mình.
- Tổng hợp và khóa kết quả của kỳ: kết quả được lưu lại, kỳ đã chốt không thêm, sửa hay xóa được dữ liệu, kể cả khi sửa thẳng trong cơ sở dữ liệu. Điểm quý, 6 tháng và năm là trung bình các kỳ đã chốt.
- Đề xuất xếp loại năm theo Điều 11 và Điều 20: trung bình các kỳ đã chốt, không xếp loại khi công tác dưới 06 tháng trừ nghỉ ốm và thai sản, không hoàn thành khi có căn cứ ở khoản 4 Điều 20, trần 20% hoặc 25% số người xuất sắc, người đứng đầu không cao hơn mức của tổ chức.
- Quyết định xếp loại năm ghi số và ngày ký của quyết định công nhận, giữ mọi phiên bản. Kiến nghị có hạn giải quyết 07 ngày làm việc.
- Lệnh `npm run sample-data` tạo dữ liệu mẫu của một sở giả định có 30 công chức và tài khoản Keycloak có role và thuộc tính `unit` cho từng người. Các tháng được chia theo ngày chạy lệnh: tháng trước chờ tổng hợp và khóa kết quả, các tháng trước nữa đã khóa, tháng này đang làm. Lệnh dừng khi ứng dụng đã có dữ liệu.

[Chưa phát hành]: https://github.com/tynnpdhsp/SaigonOS-KPI/compare/v1.2.1...HEAD
[1.2.1]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v1.2.1
[1.2.0]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v1.2.0
[1.1.1]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v1.1.1
[1.1.0]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v1.1.0
[1.0.1]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v1.0.1
[1.0.0]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v1.0.0
[1.0.0-rc.1]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v1.0.0-rc.1
[0.4.0]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v0.4.0
[0.3.0]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v0.3.0
[0.2.0]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v0.2.0
[0.1.0]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v0.1.0
