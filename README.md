<!-- SPDX-License-Identifier: Apache-2.0 -->
# SaigonOS KPI

SaigonOS KPI là ứng dụng theo dõi, đánh giá kết quả thực hiện nhiệm vụ của công chức hằng tháng theo Nghị định 335/2025/NĐ-CP. Ứng dụng chạy trên [SaigonOS](https://github.com/tynnpdhsp/SaigonOS) và được cài đặt bằng lệnh `saigonos apply`.

Ứng dụng gồm cơ sở dữ liệu, cách tính điểm tháng, đề xuất xếp loại năm, Row-Level Security (RLS) cho từng vai, quy trình giao việc, nộp và duyệt sản phẩm, phiếu tháng theo Mẫu số 01, tổng hợp và khóa kết quả tháng, bảng điều khiển, giao diện tại `/apps/kpi/` và lệnh tạo dữ liệu mẫu. Dữ liệu được đọc và ghi qua API của ứng dụng tại `/apps/kpi/api/`.

## Yêu cầu

- SaigonOS 1.4.0 trở lên đang chạy, cài đặt theo trang [Cài đặt](https://github.com/tynnpdhsp/SaigonOS/blob/main/docs/install.md) của SaigonOS.
- Node.js 24 trở lên để chạy lệnh tạo dữ liệu mẫu và khi phát triển ứng dụng.

## Cài đặt

Các lệnh sau tải file release, kiểm tra mã băm rồi cài đặt ứng dụng. Các lệnh chạy trong môi trường conda `saigonos`:

```bash
curl -fsSLO https://github.com/tynnpdhsp/SaigonOS-KPI/releases/download/v0.3.0/saigonos-kpi-0.3.0.tar.gz
curl -fsSLO https://github.com/tynnpdhsp/SaigonOS-KPI/releases/download/v0.3.0/SHA256SUMS
sha256sum --check SHA256SUMS
tar -xzf saigonos-kpi-0.3.0.tar.gz
cd saigonos-kpi-0.3.0
saigonos apply .
```

Cũng có thể lấy mã nguồn bằng Git. Khi đó, giao diện phải được build bằng Node.js trước khi cài đặt:

```bash
git clone https://github.com/tynnpdhsp/SaigonOS-KPI.git
cd SaigonOS-KPI
npm ci
npm run build
saigonos apply .
```

Giao diện nằm ở địa chỉ `/apps/kpi/`. Để địa chỉ gốc của hệ thống mở thẳng ứng dụng, chạy `saigonos init --default-app kpi` rồi `saigonos up`.

## Dữ liệu mẫu

Lệnh sau tạo một sở giả định có 30 công chức, dữ liệu từ tháng 1 tới tháng hiện tại và tài khoản Keycloak cho từng người. Các lệnh chạy trong thư mục của ứng dụng. Lệnh `npm ci` cài thư viện. Lệnh `npm run sample-data` tạo dữ liệu và in tài khoản kèm mật khẩu:

```bash
npm ci
npm run sample-data
```

Các tháng, tài khoản và các trường hợp có trong dữ liệu được trình bày ở trang [Dữ liệu mẫu](docs/sample-data.md).

## Tài liệu

- [Căn cứ pháp lý](docs/legal-basis.md): các văn bản mà ứng dụng làm theo, bộ cấu hình mặc định và cách hiểu những chỗ văn bản chưa rõ.
- [Giao việc, nộp và duyệt sản phẩm](docs/assignments.md): việc của từng vai, quy trình, rào chắn và thông báo.
- [Phiếu tháng](docs/monthly-forms.md): lập, gửi, trả lại và xác nhận phiếu theo Mẫu số 01.
- [Tổng hợp kết quả và bảng điều khiển](docs/results.md): tổng hợp và khóa kết quả tháng, hồ dữ liệu, theo dõi tiến độ, bảng điều khiển, tổng hợp quý và năm.
- [Kiến nghị](docs/appeals.md): gửi, giải quyết kiến nghị và các phiên bản kết quả.
- [Xếp loại chất lượng năm](docs/annual-rating.md): phiếu Mẫu số 02, hồ sơ, quyết định và danh sách công khai.
- [Danh mục sản phẩm](docs/catalog.md): lập, nhập từ file Excel, trình và phê duyệt danh mục.
- [Dữ liệu mẫu](docs/sample-data.md): lệnh tạo dữ liệu mẫu và nội dung của dữ liệu.
- [Phát hành phiên bản mới](docs/release.md): các bước phát hành dành cho maintainer.
- [CHANGELOG.md](CHANGELOG.md): các thay đổi của từng phiên bản.
- [ROADMAP.md](ROADMAP.md): các việc dự kiến làm sau.

## Đóng góp

Cách báo lỗi, đề xuất tính năng và gửi pull request được trình bày trong [CONTRIBUTING.md](CONTRIBUTING.md). Lỗ hổng bảo mật được báo cáo riêng theo [SECURITY.md](SECURITY.md).

## Giấy phép

Ứng dụng dùng giấy phép Apache-2.0. Toàn văn giấy phép nằm trong file [LICENSE](LICENSE). Các thư viện và công cụ cùng giấy phép của chúng được liệt kê trong [DEPENDENCIES.md](DEPENDENCIES.md).
