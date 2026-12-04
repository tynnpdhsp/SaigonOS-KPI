<!-- SPDX-License-Identifier: Apache-2.0 -->
# Phát hành phiên bản mới

Phần này dành cho maintainer của repo.

1. Đổi số phiên bản bằng lệnh `npm version X.Y.Z --no-git-tag-version`. Lệnh sửa `package.json` và `package-lock.json`. Sau đó sửa `version` trong `saigonos-app.json` cho giống.
2. Trong [CHANGELOG.md](../CHANGELOG.md), đổi tiêu đề mục "Chưa phát hành" thành `## [X.Y.Z] - YYYY-MM-DD`. Thêm một mục "Chưa phát hành" trống ở phía trên và cập nhật các đường dẫn ở cuối file.
3. Mở pull request và merge sau khi CI chạy thành công.
4. Tạo tag trên `main` rồi push tag lên GitHub:

```bash
git switch main
git pull
git tag vX.Y.Z
git push origin vX.Y.Z
```

Khi nhận được tag mới, CI thực hiện các bước sau:

- Kiểm tra tag nằm trên `main`, rồi chạy lại các kiểm tra và unit test.
- Kiểm tra tag khớp phiên bản trong `package.json`, `package-lock.json` và `saigonos-app.json`, rồi lấy release notes từ mục của phiên bản trong CHANGELOG.md.
- Đóng gói mã nguồn của tag thành `saigonos-kpi-X.Y.Z.tar.gz` bằng `git archive`, kèm file `SHA256SUMS`. Gói chỉ chứa mã nguồn của repo. Giao diện được build trên máy cài đặt.
- Tạo draft release, đính kèm hai file trên rồi công bố release.

Release sau khi công bố sẽ không thể chỉnh sửa. Do đó, chỉ push tag khi CI trên `main` đã chạy thành công.
