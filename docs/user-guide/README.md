<!-- SPDX-License-Identifier: Apache-2.0 -->
# Hướng dẫn sử dụng

Ứng dụng chạy tại địa chỉ `/apps/kpi/` của hệ thống. Menu bên trái chỉ hiện các trang của những vai trò mà tài khoản được cấp. Một người có thể có nhiều vai trò. Ví dụ, trưởng phòng vừa là công chức vừa là người đánh giá của phòng.

Mỗi trang hướng dẫn dưới đây gồm mục đích và hạn xử lý, các bước làm trên ảnh màn hình có đánh số và cách xử lý lỗi thường gặp. Ảnh được chụp trên [dữ liệu mẫu](../sample-data.md) ngày 04/12/2026 và 05/12/2026.

| Vai trò | Role | Trang hướng dẫn |
|---|---|---|
| Công chức | `kpi.cong-chuc` | [Công chức](official.md) |
| Trưởng phòng | `kpi.truong-phong` | [Trưởng phòng](unit-head.md) |
| Tổ chức cán bộ | `kpi.to-chuc-can-bo` | [Tổ chức cán bộ](personnel.md) |
| Lãnh đạo cơ quan | `kpi.lanh-dao` | [Lãnh đạo](leader.md) |
| Người đứng đầu cơ quan quản lý | `kpi.cap-tren` | [Cấp trên](superior.md) |

## Đăng nhập

- Mở địa chỉ của hệ thống. Trang mở đầu của ứng dụng hiện ra. Bấm Đăng nhập ở góc phải rồi đăng nhập bằng tài khoản do người quản trị cấp. Trang đăng nhập dùng chung cho mọi ứng dụng của hệ thống.
- Khi đã đăng nhập ở một ứng dụng khác của hệ thống, ứng dụng mở thẳng trang làm việc. Đường dẫn tới một trang cụ thể, ví dụ đường dẫn trong thông báo, mở thẳng trang đăng nhập.
- Mật khẩu dài ít nhất 8 ký tự, có chữ hoa, chữ thường, chữ số và ký tự đặc biệt. Sau 90 ngày, hệ thống yêu cầu đặt mật khẩu mới khi đăng nhập.
- Nhập sai mật khẩu 5 lần liên tiếp thì tài khoản bị khóa tạm 15 phút.
- Sau 30 phút không thao tác, phiên đăng nhập kết thúc và phải đăng nhập lại.
- Để đổi mật khẩu hoặc đăng xuất, bấm vào tên của mình ở góc phải thanh trên rồi chọn Tài khoản và mật khẩu hoặc Đăng xuất. Sau khi đăng xuất, ứng dụng quay về trang mở đầu.

## Giao diện chung

- Menu bên trái chia thành ba nhóm: Cá nhân, Giao việc và đánh giá, Tổng hợp. Trên điện thoại, bấm nút menu ở thanh trên để mở menu.
- Chuông ở thanh trên ghi số thông báo chưa đọc. Bấm vào một thông báo để đánh dấu đã đọc và mở trang liên quan.
- Nút Trợ lý ở thanh trên mở khung trợ lý AI, như ở trang [Trợ lý AI](../agent.md).
- Danh sách và trang chi tiết đang mở tự tải lại khi người khác thay đổi dữ liệu liên quan.
- Khi một ô nhập chưa đúng, lỗi hiện ngay dưới ô đó và thao tác chưa được gửi đi.
- Hướng dẫn này có trong ứng dụng tại địa chỉ `/apps/kpi/guide` và xem được khi chưa đăng nhập. Trang mở đầu có liên kết Hướng dẫn sử dụng. Khi đã đăng nhập, mục Hướng dẫn sử dụng trong menu tài khoản mở hướng dẫn ở tab mới.

## Lỗi chung

| Thông báo | Cách xử lý |
|---|---|
| Chưa đăng nhập được qua địa chỉ này | Trang được mở bằng địa chỉ http:// của một máy khác. Mở ứng dụng bằng địa chỉ https:// của hệ thống. Nếu hệ thống chưa có địa chỉ này thì báo người quản trị |
| Phiên đăng nhập đã kết thúc | Phiên đã hết hạn hoặc tài khoản bị khóa. Bấm Đăng nhập lại. Nếu vẫn không đăng nhập được thì báo người quản trị |
| Tài khoản chưa được cấp quyền dùng ứng dụng | Tài khoản chưa có role nào của ứng dụng. Đề nghị người quản trị cấp role theo bảng trên rồi đăng nhập lại |
| Tài khoản chưa gắn với hồ sơ công chức | Tài khoản đã có role nhưng chưa gắn với hồ sơ công chức. Báo tổ chức cán bộ để gắn tài khoản với hồ sơ |
| Lý do dài ít nhất 50 ký tự, hiện có 12 ký tự | Ghi rõ lý do cho đủ 50 ký tự. Mọi lý do và nội dung trả lời đều cần độ dài này |
| Máy chủ đang bận hoặc tạm thời không trả lời. Hãy thử lại sau ít giây. | Chờ vài giây rồi tải lại trang. Nếu thao tác vừa làm chưa được lưu thì làm lại |
| Dữ liệu vừa được người khác thay đổi. Hãy tải lại trang rồi thử lại. | Tải lại trang để xem dữ liệu mới nhất rồi làm lại |
| Đã lưu nhưng chưa thấy bước này trong quy trình. Hãy tải lại trang sau ít giây rồi gửi lại. | Thao tác đã được lưu nhưng quy trình chưa nhận. Tải lại trang sau ít giây rồi bấm gửi lại |
| Tài khoản của bạn không được phép thực hiện thao tác này. | Thao tác này thuộc vai trò khác. Ví dụ, chỉ người đánh giá được duyệt sản phẩm của công chức mình đánh giá |
| Hệ thống chặn thao tác này vì nội dung có dấu hiệu tấn công. Hãy bỏ các ký tự lạ rồi thử lại. | Nội dung có đoạn giống mã lệnh, ví dụ thẻ HTML. Bỏ đoạn đó rồi gửi lại |
| Kỳ đã chốt nên không thêm, sửa hay xóa được dữ liệu của kỳ | Kết quả của tháng đã được tổng hợp và khóa. Nếu chưa đồng ý với kết quả thì gửi kiến nghị |
