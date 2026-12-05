<!-- SPDX-License-Identifier: Apache-2.0 -->
# Dữ liệu mẫu

Lệnh `npm run sample-data` tạo dữ liệu của một cơ quan giả định để dùng thử ứng dụng. Lệnh tạo cả tài khoản Keycloak cho từng công chức và tải lên file sản phẩm mẫu. Lệnh cũng in phiếu Mẫu 01, Mẫu 02 ra file PDF và mở quy trình cho các công việc chưa xong. Tên người, tên cơ quan và mọi con số trong dữ liệu đều là giả định.

## Chạy lệnh

Lệnh chạy trên máy chủ đang chạy SaigonOS, sau khi đã cài đặt ứng dụng bằng `saigonos apply`. Máy cần Node.js 24 trở lên, quyền chạy `docker compose` và gọi được địa chỉ `SAIGONOS_URL` trong file `.env`. Lệnh được chạy trong thư mục của ứng dụng, sau khi cài thư viện bằng `npm ci`:

```bash
npm ci
npm run sample-data
```

| Tùy chọn | Ý nghĩa |
|---|---|
| `--home THƯ_MỤC` | Thư mục làm việc của SaigonOS. Mặc định là biến môi trường `SAIGONOS_HOME`, nếu không có thì là `~/saigonos` |
| `--today YYYY-MM-DD` | Ngày dùng để chia tháng. Mặc định là ngày hiện tại của cơ sở dữ liệu |

Ví dụ, lệnh sau tạo dữ liệu như khi chạy vào ngày 10/12/2026:

```bash
npm run sample-data -- --today 2026-12-10
```

Lệnh dừng và không thay đổi gì trong các trường hợp sau:

- Ứng dụng chưa được cài đặt.
- Cơ sở dữ liệu đã có dữ liệu của ứng dụng, ví dụ đơn vị, công chức, danh mục sản phẩm hay kỳ đánh giá.
- Keycloak đã có tài khoản trùng tên đăng nhập mà không do lệnh này tạo. Tài khoản do lệnh tạo có email dạng `<tên đăng nhập>@example.com`.

Lệnh chạy theo thứ tự sau:

1. Tạo tài khoản Keycloak và đặt mật khẩu mới cho từng công chức.
2. Đăng nhập bằng tài khoản của từng công chức, tải lên file sản phẩm mẫu và biên bản họp xếp loại năm qua API file của lõi, chờ quét mã độc xong rồi chia sẻ file cho người duyệt. Bước này mất khoảng 1 đến 2 phút.
3. Ghi dữ liệu trong một transaction.
4. In phiếu Mẫu 01 của các tháng đã khóa bằng tài khoản tổ chức cán bộ, như ở mục [Phiếu PDF](#phiếu-pdf).
5. Ghi phiên bản kết quả mới của kiến nghị được chấp nhận. Người giải quyết kiến nghị in phiếu Mẫu 01 bản mới, người quyết định xếp loại năm in phiếu Mẫu 02.
6. Mở quy trình `kpi.assignment` cho các công việc chưa xong của tháng trước và tháng đang làm, và cho các đề xuất chờ duyệt. Mở quy trình `kpi.appeal` cho các kiến nghị còn mở, như ở mục [Quy trình](#quy-trình).

Khi bước 1 đến bước 3 lỗi, lệnh xóa các tài khoản Keycloak vừa tạo. Từ bước 4, dữ liệu đã được ghi, nên khi lỗi cần [tạo lại dữ liệu mẫu](#tạo-lại-dữ-liệu-mẫu). Khi chạy xong, lệnh in tóm tắt dữ liệu, các việc còn phải xong trước khi tổng hợp và khóa kết quả tháng trước, các trường hợp có trong dữ liệu và bảng tài khoản. Mật khẩu được sinh ngẫu nhiên và chỉ hiện một lần trong bảng này.

## Các tháng

Các tháng được chia theo ngày chạy lệnh:

- Tháng hiện tại là tháng đang làm. Tháng này có công việc đã duyệt, chờ duyệt, phải làm lại, quá hạn, chưa tới hạn, một công việc có hạn vào ngày làm việc kế tiếp và một công việc mà người được giao báo không làm được. Tháng này có đề xuất công việc phát sinh và nhật ký công việc. Phiếu tháng chỉ gửi được từ ngày cuối của kỳ, nên phiếu của tháng này có ba trạng thái: chưa lập, đang soạn dở và đã ghi đủ 10 mục cùng hai phần tự nhận xét để chờ ngày gửi. Tài khoản `ltpthao` chưa lập phiếu.
- Tháng trước còn hai việc trước khi tổng hợp và khóa kết quả: công việc báo xong gần nhất của Giám đốc chờ duyệt và phiếu tháng của Giám đốc chờ xác nhận. Chủ tịch Ủy ban nhân dân tỉnh X đánh giá Giám đốc, nên duyệt công việc và xác nhận phiếu này bằng tài khoản `hmdat`. Các công việc khác đã được duyệt, các phiếu khác đã được xác nhận và lãnh đạo đã có điểm đ, e. Do đó, tổ chức cán bộ thử được việc tổng hợp và khóa kết quả bị chặn, rồi khóa kết quả sau khi Chủ tịch xử lý xong hai việc này.
- Các tháng từ tháng 1 đến trước tháng trước đã được tổng hợp và khóa kết quả.

Ví dụ, chạy lệnh ngày 10/12/2026 thì tháng 1 đến tháng 10/2026 đã khóa kết quả, tháng 11/2026 chờ tổng hợp và khóa kết quả, tháng 12/2026 đang làm. Tháng được tính theo kỳ của ứng dụng. Do đó, chạy lệnh sau ngày 15/12 thì tháng đang làm là tháng 1 năm sau, như cách hiểu 7 ở trang [Căn cứ pháp lý](legal-basis.md).

Thời điểm khóa kết quả của các tháng đã khóa là lúc chạy lệnh.

## Cơ quan

Cơ quan giả định là Sở Khoa học và Công nghệ tỉnh X. Sở có Giám đốc, hai Phó Giám đốc, Văn phòng Sở và 4 phòng, tổng cộng 30 công chức. Cơ quan quản lý của Sở là Ủy ban nhân dân tỉnh X, chỉ có Chủ tịch. Mã đơn vị được ghi vào thuộc tính `unit` của tài khoản Keycloak. Địa danh của Sở là X, dùng ở dòng ngày tháng của phiếu PDF.

| Mã đơn vị | Tên |
|---|---|
| `SKHCN` | Sở Khoa học và Công nghệ tỉnh X |
| `SKHCN-VP` | Văn phòng Sở |
| `SKHCN-KHTC` | Phòng Kế hoạch - Tài chính |
| `SKHCN-QLKH` | Phòng Quản lý khoa học |
| `SKHCN-QLCN` | Phòng Quản lý công nghệ và đổi mới sáng tạo |
| `SKHCN-CDS` | Phòng Chuyển đổi số |
| `UBND` | Ủy ban nhân dân tỉnh X |

Mỗi công chức có role `kpi.cong-chuc`. Người đứng đầu các phòng có thêm `kpi.truong-phong`, Giám đốc và Phó Giám đốc có thêm `kpi.lanh-dao`, chuyên viên tổ chức cán bộ có thêm `kpi.to-chuc-can-bo`. Người đánh giá được xác định theo Điều 10 Nghị định 335/2025/NĐ-CP. Giám đốc do Chủ tịch Ủy ban nhân dân tỉnh X đánh giá. Tài khoản của Chủ tịch chỉ có role `kpi.cap-tren`. Mỗi cấp phó được phân công phụ trách hai người, và điểm d của cấp phó tính theo hai người này.

| Tài khoản | Họ và tên | Chức vụ | Đơn vị | Role |
|---|---|---|---|---|
| `lqthinh` | Lê Quang Thịnh | Giám đốc | `SKHCN` | `kpi.cong-chuc`, `kpi.lanh-dao` |
| `vtmhanh` | Vũ Thị Minh Hạnh | Phó Giám đốc | `SKHCN` | `kpi.cong-chuc`, `kpi.lanh-dao` |
| `vmkhoi` | Võ Minh Khôi | Phó Giám đốc | `SKHCN` | `kpi.cong-chuc`, `kpi.lanh-dao` |
| `pqvinh` | Phan Quốc Vinh | Chánh Văn phòng | `SKHCN-VP` | `kpi.cong-chuc`, `kpi.truong-phong` |
| `ntlanh` | Ngô Thị Lan Anh | Phó Chánh Văn phòng | `SKHCN-VP` | `kpi.cong-chuc` |
| `dtttam` | Đỗ Thị Thanh Tâm | Chuyên viên chính | `SKHCN-VP` | `kpi.cong-chuc`, `kpi.to-chuc-can-bo` |
| `bmquan` | Bùi Minh Quân | Chuyên viên | `SKHCN-VP` | `kpi.cong-chuc` |
| `ltkoanh` | Lý Thị Kim Oanh | Văn thư viên | `SKHCN-VP` | `kpi.cong-chuc` |
| `tvloc` | Trịnh Văn Lộc | Chuyên viên | `SKHCN-VP` | `kpi.cong-chuc` |
| `dhnghia` | Đặng Hữu Nghĩa | Trưởng phòng | `SKHCN-KHTC` | `kpi.cong-chuc`, `kpi.truong-phong` |
| `mttthao` | Mai Thị Thu Thảo | Phó Trưởng phòng | `SKHCN-KHTC` | `kpi.cong-chuc` |
| `cnhan` | Châu Ngọc Hân | Chuyên viên | `SKHCN-KHTC` | `kpi.cong-chuc` |
| `tqhuy` | Tạ Quang Huy | Chuyên viên | `SKHCN-KHTC` | `kpi.cong-chuc` |
| `ltbtran` | Lâm Thị Bảo Trân | Kế toán viên | `SKHCN-KHTC` | `kpi.cong-chuc` |
| `dtlong` | Dương Thành Long | Trưởng phòng | `SKHCN-QLKH` | `kpi.cong-chuc`, `kpi.truong-phong` |
| `htnbich` | Hà Thị Ngọc Bích | Phó Trưởng phòng | `SKHCN-QLKH` | `kpi.cong-chuc` |
| `katuan` | Kiều Anh Tuấn | Chuyên viên chính | `SKHCN-QLKH` | `kpi.cong-chuc` |
| `tndlinh` | Tôn Nữ Diệu Linh | Chuyên viên | `SKHCN-QLKH` | `kpi.cong-chuc` |
| `lvsang` | La Văn Sang | Chuyên viên | `SKHCN-QLKH` | `kpi.cong-chuc` |
| `cmtri` | Cao Minh Trí | Trưởng phòng | `SKHCN-QLCN` | `kpi.cong-chuc`, `kpi.truong-phong` |
| `ltpthao` | Lưu Thị Phương Thảo | Chuyên viên | `SKHCN-QLCN` | `kpi.cong-chuc` |
| `tbnam` | Thái Bảo Nam | Chuyên viên | `SKHCN-QLCN` | `kpi.cong-chuc` |
| `qtmduyen` | Quách Thị Mỹ Duyên | Chuyên viên | `SKHCN-QLCN` | `kpi.cong-chuc` |
| `ovtai` | Ông Văn Tài | Chuyên viên | `SKHCN-QLCN` | `kpi.cong-chuc` |
| `nhphuc` | Nguyễn Hoàng Phúc | Trưởng phòng | `SKHCN-CDS` | `kpi.cong-chuc`, `kpi.truong-phong` |
| `ttkvy` | Trần Thị Khánh Vy | Phó Trưởng phòng | `SKHCN-CDS` | `kpi.cong-chuc` |
| `hdkhoa` | Hồ Đăng Khoa | Chuyên viên | `SKHCN-CDS` | `kpi.cong-chuc` |
| `pttxuan` | Phùng Thị Thanh Xuân | Chuyên viên | `SKHCN-CDS` | `kpi.cong-chuc` |
| `dgbao` | Đinh Gia Bảo | Chuyên viên | `SKHCN-CDS` | `kpi.cong-chuc` |
| `lthnhung` | Lại Thị Hồng Nhung | Chuyên viên | `SKHCN-CDS` | `kpi.cong-chuc` |
| `hmdat` | Hoàng Minh Đạt | Chủ tịch | `UBND` | `kpi.cap-tren` |

Để thử theo từng vai trò, có thể dùng `ltpthao` cho công chức, `cmtri` cho trưởng phòng, `dtttam` cho tổ chức cán bộ, `lqthinh` cho lãnh đạo và `hmdat` cho người đánh giá Giám đốc.

## Danh mục sản phẩm

- Danh mục của năm có kỳ đánh giá do tổ chức cán bộ trình ngày làm việc đầu tháng 12 năm trước và được Chủ tịch Ủy ban nhân dân tỉnh X phê duyệt 3 ngày sau đó, trước kỳ tháng 1 (khoản 2 Điều 13). Danh mục có 20 sản phẩm thuộc nhóm 1 đến nhóm 4. Sản phẩm chuẩn là "Soạn thảo văn bản hành chính" với 5 điểm. Một sản phẩm chuẩn được tính là 2 giờ làm việc, dùng để quy đổi việc tính theo giờ.
- 13 sản phẩm và điểm của chúng lấy từ bảng ví dụ ở mục 2 Phụ lục IV của sổ tay. Các sản phẩm chỉ có ở cơ quan trung ương, như dự thảo nghị định hay thông tư, không được đưa vào. 7 sản phẩm còn lại lấy từ ví dụ lập danh mục ở mục 1 Phụ lục IV. Sổ tay không chấm điểm các sản phẩm này, nên dữ liệu mẫu tự đặt điểm trong khung điểm của nhóm.
- Danh mục của năm sau đang chờ phê duyệt. Tổ chức cán bộ trình lần đầu, Chủ tịch trả lại kèm lý do còn thiếu hai sản phẩm của nhóm 2, tổ chức cán bộ bổ sung rồi trình lại vào ngày làm việc trước ngày chạy lệnh. Danh mục này có thêm 2 sản phẩm và chấm "Phát hành văn bản" 3 điểm, cho hệ số 0,6 như câu ví dụ ở Chương II của sổ tay.

## Sổ đăng ký văn bản đi

File `scripts/sample/files/so-dang-ky-van-ban-di.xlsx` là sổ đăng ký văn bản đi của Sở trong 12 tháng, từ ngày 01/12/2025 đến ngày 30/11/2026. Sổ có 297 văn bản và 10 cột theo mẫu ở mục I Phụ lục IV Nghị định 30/2020/NĐ-CP. File được dùng để thử nút "Lập nháp bằng agent" ở trang chi tiết của danh mục nháp. Lệnh `npm run sample-data` không dùng file này.

Sổ có báo cáo định kỳ, quyết định thành lập hội đồng, kế hoạch, tờ trình, giấy mời và công văn của Văn phòng Sở và 4 phòng. Số văn bản được đánh lại từ 01 ở văn bản đầu tiên của năm 2026. Ngày văn bản là ngày làm việc theo lịch nghỉ lễ của ứng dụng. Một số trích yếu có họ tên công chức của Sở hoặc họ tên người dân, dùng để thử việc che họ tên trước khi gửi tới service AI. Họ tên người dân đều là giả định.

File được tạo lại bằng lệnh `node scripts/sample/register.ts` từ dữ liệu trong chính file này.

## Các trường hợp có trong dữ liệu

Mỗi công chức được giao các việc phù hợp với vị trí việc làm, gồm việc theo danh mục, việc ngoài danh mục có hệ số tạm, việc bổ trợ quy đổi theo giờ, việc làm chung chia tỷ trọng, việc nhận thêm và việc đột xuất. Một số việc chậm hạn, phải làm lại hoặc chỉ hoàn thành một phần. Một số việc chậm hoặc phải làm lại được người đánh giá xác nhận lý do khách quan. Ở một số phiếu tháng, người đánh giá sửa điểm tự chấm và ghi lý do.

Dữ liệu có các trường hợp sau. Những trường hợp gắn với tháng chỉ có khi các tháng đó đã có dữ liệu.

- Năm chuyên viên đạt từ 93 điểm trở lên ở mọi tháng: Bùi Minh Quân, Tạ Quang Huy, Kiều Anh Tuấn, Tôn Nữ Diệu Linh và Hồ Đăng Khoa. Số người này nhiều hơn số người hoàn thành xuất sắc nhiệm vụ tối đa của nhóm chuyên viên theo tỷ lệ 20% ở điểm a khoản 5 Điều 20.
- Chánh Văn phòng Phan Quốc Vinh có điểm cao, nhưng mức xếp loại năm của Văn phòng Sở chỉ là hoàn thành tốt nhiệm vụ. Theo khoản 6 Điều 20, người đứng đầu không được xếp loại cao hơn mức của tổ chức. Sở và các phòng còn lại có mức hoàn thành xuất sắc nhiệm vụ, trừ Phòng Quản lý công nghệ và đổi mới sáng tạo có mức hoàn thành tốt nhiệm vụ.
- Ông Văn Tài có tháng đã khóa gần nhất dưới 50 điểm. Trong tháng đó, điểm d của Trưởng phòng Cao Minh Trí và của Giám đốc còn 50%, và Trưởng phòng Cao Minh Trí bị chấm 50% ở điểm đ. Ông Văn Tài cũng gửi một kiến nghị về kết quả của tháng này. Trong tháng đang làm, Ông Văn Tài có công việc quá hạn mà chưa có công việc nào được duyệt, nên là người duy nhất có điểm dự báo dưới 50. Hẹn giờ báo quá hạn của quy trình chạy lúc 8 giờ ngày sau hạn và báo nguy cơ này cho Ông Văn Tài và Trưởng phòng Cao Minh Trí trong ứng dụng. Chạy lệnh vào ngày đầu của kỳ thì chưa có công việc nào quá hạn nên chưa có ai có nguy cơ. Chạy lệnh vào ngày thứ hai của kỳ thì thông báo này có từ 8 giờ sáng.
- Thái Bảo Nam bị kỷ luật khiển trách trong năm, nên được đề xuất xếp loại năm là không hoàn thành nhiệm vụ (khoản 4 Điều 20).
- Đinh Gia Bảo vào làm từ tháng thứ tư trước tháng đang làm, nên chưa đủ 06 tháng để xếp loại năm (khoản 1 Điều 11).
- Lại Thị Hồng Nhung nghỉ thai sản từ tháng 1 đến tháng 3. La Văn Sang nghỉ ốm một tháng, Trịnh Văn Lộc nghỉ việc riêng không hưởng lương một tháng. Tháng nghỉ không có việc và không có điểm.
- Ở tháng đã khóa thứ hai tính từ cuối và ở tháng đang làm, mỗi tháng có một việc được chuyển cho đồng nghiệp. Việc chuyển đi vẫn được tính vào tổng số việc được giao của người chuyển.
- Có bốn kiến nghị về kết quả các tháng đã khóa. Kiến nghị của Châu Ngọc Hân không được chấp nhận. Kiến nghị của Lưu Thị Phương Thảo về tháng đã khóa thứ ba tính từ cuối được Trưởng phòng Cao Minh Trí chấp nhận: điểm tiêu chí kết quả tăng 4,5 điểm ở phiên bản 2, phiên bản 1 vẫn được giữ. Kiến nghị của Ông Văn Tài còn trong hạn 07 ngày làm việc. Kiến nghị của Quách Thị Mỹ Duyên đã quá hạn.
- Trong tháng đang làm, Quách Thị Mỹ Duyên báo không làm được một công việc. Công việc này chờ Trưởng phòng Cao Minh Trí chuyển cho người khác hoặc giữ người làm.
- Trong tháng đang làm, Thái Bảo Nam và Kiều Anh Tuấn có đề xuất công việc phát sinh chờ duyệt. Đề xuất của Hồ Đăng Khoa bị từ chối kèm lý do. Đề xuất của Châu Ngọc Hân được chấp nhận và trở thành công việc đột xuất.
- Công chức có nhật ký công việc của tháng đang làm, ghi vào các ngày làm việc từ lúc được giao, mỗi người mỗi ngày không quá 8 giờ.

## Xếp loại năm

Dữ liệu có xếp loại năm khi năm của tháng trước đã có ít nhất 6 tháng đã khóa kết quả. Các bước diễn ra trong mấy ngày làm việc ngay trước ngày chạy lệnh:

- Ngày làm việc thứ ba hoặc thứ tư trước ngày chạy lệnh, công chức lập phiếu tự xếp loại theo Mẫu 02. Lưu Thị Phương Thảo, Phùng Thị Thanh Xuân và Lại Thị Hồng Nhung chưa lập phiếu. Đinh Gia Bảo chưa đủ 06 tháng nên không có phiếu.
- Ngày làm việc thứ hai trước ngày chạy lệnh, tổ chức cán bộ tải lên biên bản họp của Văn phòng Sở, Phòng Kế hoạch - Tài chính và Phòng Quản lý khoa học, rồi đề xuất mức cho từng người của ba đơn vị này. Tôn Nữ Diệu Linh đủ điểm xuất sắc nhưng được đề xuất hoàn thành tốt nhiệm vụ. Tổ chức cán bộ không tự lập hồ sơ của mình, nên Đỗ Thị Thanh Tâm chưa có hồ sơ.
- Ngày làm việc trước ngày chạy lệnh, Giám đốc ký Quyết định số 125/QĐ-SKHCN xếp loại 10 người của Văn phòng Sở và Phòng Kế hoạch - Tài chính. Danh sách công khai có 10 người này.
- Phòng Quản lý khoa học chờ Giám đốc quyết định. Kiều Anh Tuấn được đề xuất hoàn thành xuất sắc nhiệm vụ, nhưng nhóm chuyên viên đã đủ số người xuất sắc tối đa theo tỷ lệ 20% ở điểm a khoản 5 Điều 20. Do đó, quyết định mức xuất sắc cho Kiều Anh Tuấn bị chặn.
- Các đơn vị khác mới có phiếu tự xếp loại.

## Lịch sử xử lý và file sản phẩm

Mỗi công việc có lịch sử xử lý như khi làm trên giao diện: các lần báo xong, yêu cầu làm lại, duyệt đạt kèm lý do khách quan nếu có. Công việc đã chuyển cho người khác có lần báo không làm được và lần chuyển công việc. Ngày xong là ngày của lần báo xong được duyệt.

Mỗi lần báo xong ở tháng trước và tháng đang làm kèm một file PDF mẫu. File được tải lên bằng tài khoản của người được giao, được ClamAV quét mã độc và được chia sẻ cho người duyệt. Do đó, người duyệt mở được file như khi công chức nộp thật, còn trưởng phòng khác không thấy file. Các tháng đã khóa trước đó có lịch sử xử lý nhưng không kèm file.

File PDF mẫu nằm trong thư mục `scripts/sample/files` và có ba loại: báo cáo, công văn và biên bản. Loại file được chọn theo sản phẩm đầu ra của công việc. Mỗi file PDF được in từ file HTML cùng tên bằng chức năng in ra PDF của trình duyệt.

Ba file được trình bày theo Phụ lục III Nghị định 30/2020/NĐ-CP về công tác văn thư: báo cáo theo Mẫu 1.4 (văn bản có tên loại), công văn theo Mẫu 1.5 và biên bản theo Mẫu 1.9. Phông chữ, cỡ chữ, lề trang và vị trí các thành phần theo Phụ lục I của Nghị định này. Số văn bản và ngày ban hành để trống như bản dự thảo, vì mỗi file được dùng cho nhiều lần nộp.

Thư mục này còn có biên bản họp nhận xét, đánh giá công chức của ba đơn vị ở mục [Xếp loại năm](#xếp-loại-năm), cũng theo Mẫu 1.9. Ngày họp để trống vì ngày chạy lệnh thay đổi. Tổ chức cán bộ tải các biên bản này lên và chia sẻ cho Giám đốc.

## Phiếu PDF

Lệnh in phiếu bằng bộ tạo PDF của giao diện, chạy trong Node.js với phông chữ Tinos của gói npm `@expo-google-fonts/tinos`. Mỗi phiếu được tải lên bằng tài khoản của người in và được quét mã độc. Phiếu được chia sẻ cho công chức, cho người đánh giá hoặc người quyết định, cho role tổ chức cán bộ và role lãnh đạo. Sau đó phiếu được ghi vào bảng `result_documents` kèm mã băm do lõi tính.

- Tổ chức cán bộ Đỗ Thị Thanh Tâm in phiếu Mẫu 01 của mọi công chức có kết quả ở các tháng đã khóa, như khi tổng hợp và khóa kết quả tháng.
- Trưởng phòng Cao Minh Trí in phiếu Mẫu 01 bản 2 của Lưu Thị Phương Thảo sau khi chấp nhận kiến nghị. Phiếu bản 1 vẫn được giữ.
- Giám đốc in phiếu Mẫu 02 của 10 người đã có quyết định xếp loại năm.

Tháng trước chưa khóa kết quả nên chưa có phiếu. Khi tháng 1 đến tháng 10 đã khóa, lệnh in khoảng 300 phiếu trong khoảng 1 đến 2 phút.

## Quy trình

Công việc chưa xong của tháng trước và tháng đang làm, và đề xuất chờ duyệt, có quy trình `kpi.assignment` đang chờ ở đúng bước:

| Trạng thái | Bước đang chờ | Người xử lý |
|---|---|---|
| Đang làm, phải làm lại hoặc quá hạn | Thực hiện | Người được giao |
| Chờ duyệt | Duyệt sản phẩm | Người duyệt |
| Báo không làm được | Xử lý công việc không làm được | Người duyệt |
| Đề xuất chờ duyệt | Duyệt công việc phát sinh | Người duyệt |

Kiến nghị còn mở có quy trình `kpi.appeal` chờ ở hẹn giờ hết hạn giải quyết. Hẹn giờ của kiến nghị đã quá hạn chạy ngay khi quy trình được mở, nên Trưởng phòng Cao Minh Trí và Giám đốc nhận thông báo kiến nghị quá hạn trong ứng dụng.

Lệnh mở quy trình qua REST API của Operaton bằng tài khoản `core`, bắt đầu ngay tại bước đang chờ. Bước mở công việc không chạy lại, nên công chức không nhận hàng loạt thông báo công việc mới. Hẹn giờ nhắc trước hạn và báo quá hạn đã qua lúc chạy lệnh chỉ tạo thông báo trong ứng dụng, không gửi tin Telegram.

## Tạo lại dữ liệu mẫu

Dữ liệu của tháng đã khóa không sửa hay xóa được, kể cả khi sửa thẳng trong cơ sở dữ liệu. Để tạo lại dữ liệu mẫu, gỡ hẳn ứng dụng, cài đặt lại rồi chạy lại lệnh trong thư mục của ứng dụng:

```bash
saigonos remove kpi --purge --yes
saigonos apply .
npm run sample-data
```

Lệnh dùng lại các tài khoản Keycloak do chính lệnh tạo ở lần trước và đặt mật khẩu mới cho các tài khoản này.
