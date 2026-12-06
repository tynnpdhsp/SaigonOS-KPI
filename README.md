<!-- SPDX-License-Identifier: Apache-2.0 -->
# SaigonOS KPI

SaigonOS KPI là ứng dụng theo dõi, đánh giá kết quả thực hiện nhiệm vụ của công chức hằng tháng theo Nghị định 335/2025/NĐ-CP. Ứng dụng chạy trên [SaigonOS](https://github.com/tynnpdhsp/SaigonOS) và được cài đặt bằng lệnh `saigonos apply`.

![Trang mở đầu của ứng dụng với Bảng điều khiển và trang Điểm của tôi trên dữ liệu mẫu](docs/images/portal.png)

## Kiến trúc

Ứng dụng không có backend riêng. Các phần của ứng dụng chạy trên những thành phần có sẵn của SaigonOS:

| Phần của ứng dụng | Mã nguồn | Thành phần của SaigonOS |
|---|---|---|
| Dữ liệu, cách tính điểm, Row-Level Security (RLS) | [database](database) | PostgreSQL, PostgREST tạo REST API tại `/apps/kpi/api/` |
| Quy trình giao việc, kiến nghị và hẹn giờ nhắc việc | [processes](processes) | Operaton |
| Giao diện viết bằng React và Ant Design | [web](web) | Service `core` phục vụ bản build tại `/apps/kpi/` |
| Role, luật truy cập API, chốt số liệu theo tháng | [saigonos-app.json](saigonos-app.json) | Keycloak, APISIX, OPA, hồ dữ liệu |
| File sản phẩm, phiếu PDF Mẫu số 01 và Mẫu số 02 | [web/src/services](web/src/services) | Kho file SeaweedFS, quét mã độc bằng ClamAV |
| Thông báo và cập nhật tức thời | [database](database) | Telegram, email và Centrifugo qua service `core` |
| Trợ lý AI và agent lập danh mục nháp | [web/src/agent](web/src/agent) | Service `core` gắn khóa rồi chuyển lời gọi tới service AI bên ngoài |

Lệnh `saigonos apply .` đọc bản khai báo `saigonos-app.json` rồi cài đặt từng phần vào lõi. Lệnh tạo schema `kpi` và chạy các file SQL. Sau đó, lệnh tạo realm role và client trên Keycloak, tạo route trên APISIX và triển khai các file BPMN lên Operaton. Các thành phần của lõi được trình bày ở [README của SaigonOS](https://github.com/tynnpdhsp/SaigonOS#thành-phần).

## Yêu cầu

- SaigonOS 1.4.2 trở lên đang chạy, cài đặt theo trang [Cài đặt](https://github.com/tynnpdhsp/SaigonOS/blob/main/docs/install.md) của SaigonOS.
- Node.js 24 trở lên để build giao diện và chạy lệnh tạo dữ liệu mẫu. Trong môi trường conda `saigonos`, lệnh `conda install -c conda-forge nodejs=24` cài đặt Node.js.

## Cài đặt

Các lệnh sau tải file release, kiểm tra mã băm, build giao diện rồi cài đặt ứng dụng. File release chỉ chứa mã nguồn, nên lệnh `npm ci` tải các thư viện của giao diện từ npm. Các lệnh chạy trong môi trường conda `saigonos`:

```bash
curl -fsSLO https://github.com/tynnpdhsp/SaigonOS-KPI/releases/download/v1.2.0/saigonos-kpi-1.2.0.tar.gz
curl -fsSLO https://github.com/tynnpdhsp/SaigonOS-KPI/releases/download/v1.2.0/SHA256SUMS
sha256sum --check SHA256SUMS
tar -xzf saigonos-kpi-1.2.0.tar.gz
cd saigonos-kpi-1.2.0
npm ci
npm run build
saigonos apply .
```

Cũng có thể lấy mã nguồn bằng Git:

```bash
git clone https://github.com/tynnpdhsp/SaigonOS-KPI.git
cd SaigonOS-KPI
npm ci
npm run build
saigonos apply .
```

Giao diện nằm ở địa chỉ `/apps/kpi/`. API của ứng dụng nằm ở địa chỉ `/apps/kpi/api/`. Để địa chỉ gốc của hệ thống mở thẳng ứng dụng, chạy `saigonos init --default-app kpi` rồi `saigonos up`.

Trợ lý AI chỉ bật khi file `.env` của SaigonOS có khóa API ở dòng `KPI_AI_KEY`. Sau khi thêm khóa, chạy `saigonos up`. Khi chưa có khóa, các chức năng khác vẫn chạy đủ, như ở trang [Trợ lý AI](docs/agent.md).

Trình duyệt chỉ cho đăng nhập khi giao diện được mở qua HTTPS hoặc qua địa chỉ localhost. Để mở giao diện từ máy khác, triển khai SaigonOS với HTTPS theo trang [Triển khai lên máy chủ](https://github.com/tynnpdhsp/SaigonOS/blob/main/docs/admin/deploy.md) của SaigonOS. Khi chưa có HTTPS, giữ địa chỉ mặc định `http://localhost:9080` của SaigonOS và tạo SSH tunnel từ máy đang dùng, với `ubuntu@dx.example.com` là tài khoản SSH và địa chỉ của máy cài đặt:

```bash
ssh -L 9080:127.0.0.1:9080 ubuntu@dx.example.com
```

Sau đó mở http://localhost:9080/apps/kpi/ trên máy đang dùng.

## Dữ liệu mẫu

Lệnh sau tạo một sở giả định có 30 công chức, dữ liệu từ tháng 1 tới tháng hiện tại và tài khoản Keycloak cho từng người. Các lệnh chạy trong thư mục của ứng dụng. Lệnh `npm ci` cài thư viện. Lệnh `npm run sample-data` tạo dữ liệu và in tài khoản kèm mật khẩu:

```bash
npm ci
npm run sample-data
```

Các tháng, tài khoản và các trường hợp có trong dữ liệu được trình bày ở trang [Dữ liệu mẫu](docs/sample-data.md).

## Tài liệu

- [Hướng dẫn sử dụng](docs/user-guide/README.md): các bước làm trên giao diện của từng vai trò, kèm ảnh màn hình và cách xử lý lỗi thường gặp.
- [Căn cứ pháp lý](docs/legal-basis.md): các văn bản mà ứng dụng làm theo, bộ cấu hình mặc định và cách hiểu những chỗ văn bản chưa rõ.
- [Giao việc, nộp và duyệt sản phẩm](docs/assignments.md): việc của công chức và người đánh giá, quy trình, quy tắc và thông báo.
- [Phiếu tháng](docs/monthly-forms.md): lập, gửi, trả lại và xác nhận phiếu theo Mẫu số 01.
- [Tổng hợp kết quả và bảng điều khiển](docs/results.md): tổng hợp và khóa kết quả tháng, hồ dữ liệu, theo dõi tiến độ, bảng điều khiển, tổng hợp quý và năm.
- [Kiến nghị](docs/appeals.md): gửi, giải quyết kiến nghị và các phiên bản kết quả.
- [Xếp loại chất lượng năm](docs/annual-rating.md): phiếu Mẫu số 02, hồ sơ, quyết định và danh sách công khai.
- [Danh mục sản phẩm](docs/catalog.md): lập, nhập từ file Excel, trình và phê duyệt danh mục.
- [Trợ lý AI](docs/agent.md): khung trợ lý, agent lập danh mục nháp, khóa của service AI, dữ liệu gửi đi và cách tắt trợ lý.
- [Đánh giá rủi ro của trợ lý AI](docs/ai-risk.md): rủi ro, biện pháp kiểm soát và sự giám sát của con người theo NIST AI RMF.
- [Dữ liệu mẫu](docs/sample-data.md): lệnh tạo dữ liệu mẫu và nội dung của dữ liệu.
- [Phát hành phiên bản mới](docs/release.md): các bước phát hành dành cho maintainer.
- [CHANGELOG.md](CHANGELOG.md): các thay đổi của từng phiên bản.
- [ROADMAP.md](ROADMAP.md): các việc dự kiến làm sau.

## Đóng góp

Cách báo lỗi, đề xuất tính năng và gửi pull request được trình bày trong [CONTRIBUTING.md](CONTRIBUTING.md). Lỗ hổng bảo mật được báo cáo riêng theo [SECURITY.md](SECURITY.md).

## Giấy phép

Ứng dụng dùng giấy phép Apache-2.0. Toàn văn giấy phép nằm trong file [LICENSE](LICENSE). Các thư viện và công cụ cùng giấy phép của chúng được liệt kê trong [DEPENDENCIES.md](DEPENDENCIES.md).
