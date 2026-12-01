<!-- SPDX-License-Identifier: Apache-2.0 -->
# Nhật ký thay đổi

File này ghi lại các thay đổi đáng chú ý của SaigonOS KPI. Cách ghi tuân theo [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Số phiên bản tuân theo [Semantic Versioning](https://semver.org/lang/vi/).

Mục "Chưa phát hành" ghi các thay đổi đã có trên `main` nhưng chưa có trong release nào.

## [Chưa phát hành]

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

[Chưa phát hành]: https://github.com/tynnpdhsp/SaigonOS-KPI/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/tynnpdhsp/SaigonOS-KPI/releases/tag/v0.1.0
