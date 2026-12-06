<!-- SPDX-License-Identifier: Apache-2.0 -->
# Thư viện và gói phụ thuộc

File này liệt kê các thư viện và công cụ mà ứng dụng sử dụng. Mỗi dòng ghi phiên bản, giấy phép, mô tả và nguồn. File do lệnh `npm run deps` tạo ra từ `package.json` và `package-lock.json`. Không sửa trực tiếp file này.

Ứng dụng chạy trên [SaigonOS](https://github.com/tynnpdhsp/SaigonOS), một dự án dùng giấy phép Apache-2.0. Ứng dụng không đóng gói phần mềm nào của SaigonOS.

## Thư viện đi kèm ứng dụng

Các thư viện này được npm tải về và đóng gói vào giao diện khi build trên máy cài đặt, không nằm trong file release. Danh sách được lấy từ `package-lock.json`, kể cả phụ thuộc gián tiếp.

| Thư viện | Phiên bản | Giấy phép | Mô tả | Nguồn |
|---|---|---|---|---|
| @ant-design/colors | 8.0.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@ant-design/colors/v/8.0.1 |
| @ant-design/cssinjs | 2.1.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@ant-design/cssinjs/v/2.1.2 |
| @ant-design/cssinjs-utils | 2.1.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@ant-design/cssinjs-utils/v/2.1.2 |
| @ant-design/fast-color | 3.0.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@ant-design/fast-color/v/3.0.1 |
| @ant-design/icons | 6.3.4 | MIT | Biểu tượng dạng nét của Ant Design | https://www.npmjs.com/package/@ant-design/icons/v/6.3.4 |
| @ant-design/icons-svg | 4.6.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@ant-design/icons-svg/v/4.6.0 |
| @ant-design/react-slick | 2.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@ant-design/react-slick/v/2.0.0 |
| @babel/runtime | 7.29.16 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@babel/runtime/v/7.29.16 |
| @babel/runtime | 8.1.4 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@babel/runtime/v/8.1.4 |
| @emotion/hash | 0.8.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@emotion/hash/v/0.8.0 |
| @emotion/unitless | 0.7.5 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@emotion/unitless/v/0.7.5 |
| @expo-google-fonts/tinos | 0.4.2 | MIT AND OFL-1.1 | Phông chữ Tinos của phiếu PDF Mẫu 01 và Mẫu 02, đủ chữ tiếng Việt, cùng độ rộng chữ với Times New Roman | https://www.npmjs.com/package/@expo-google-fonts/tinos/v/0.4.2 |
| @noble/ciphers | 2.4.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@noble/ciphers/v/2.4.0 |
| @noble/hashes | 2.4.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@noble/hashes/v/2.4.0 |
| @pdfmake/svg-to-pdfkit | 0.2.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@pdfmake/svg-to-pdfkit/v/0.2.0 |
| @protobufjs/aspromise | 1.1.2 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@protobufjs/aspromise/v/1.1.2 |
| @protobufjs/base64 | 1.1.2 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@protobufjs/base64/v/1.1.2 |
| @protobufjs/codegen | 2.0.5 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@protobufjs/codegen/v/2.0.5 |
| @protobufjs/eventemitter | 1.1.1 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@protobufjs/eventemitter/v/1.1.1 |
| @protobufjs/fetch | 1.1.1 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@protobufjs/fetch/v/1.1.1 |
| @protobufjs/float | 1.0.2 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@protobufjs/float/v/1.0.2 |
| @protobufjs/path | 1.1.2 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@protobufjs/path/v/1.1.2 |
| @protobufjs/pool | 1.1.0 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@protobufjs/pool/v/1.1.0 |
| @protobufjs/utf8 | 1.1.2 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@protobufjs/utf8/v/1.1.2 |
| @rc-component/async-validator | 6.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/async-validator/v/6.0.0 |
| @rc-component/cascader | 1.26.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/cascader/v/1.26.0 |
| @rc-component/checkbox | 2.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/checkbox/v/2.0.0 |
| @rc-component/collapse | 1.3.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/collapse/v/1.3.0 |
| @rc-component/color-picker | 3.1.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/color-picker/v/3.1.1 |
| @rc-component/context | 2.0.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/context/v/2.0.2 |
| @rc-component/dialog | 1.10.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/dialog/v/1.10.0 |
| @rc-component/drawer | 1.4.3 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/drawer/v/1.4.3 |
| @rc-component/dropdown | 2.0.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/dropdown/v/2.0.1 |
| @rc-component/form | 1.8.6 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/form/v/1.8.6 |
| @rc-component/image | 1.10.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/image/v/1.10.1 |
| @rc-component/input | 1.4.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/input/v/1.4.2 |
| @rc-component/input-number | 1.8.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/input-number/v/1.8.0 |
| @rc-component/listy | 1.4.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/listy/v/1.4.0 |
| @rc-component/mentions | 1.14.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/mentions/v/1.14.1 |
| @rc-component/menu | 1.6.3 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/menu/v/1.6.3 |
| @rc-component/mini-decimal | 1.1.4 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/mini-decimal/v/1.1.4 |
| @rc-component/motion | 1.4.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/motion/v/1.4.0 |
| @rc-component/mutate-observer | 2.0.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/mutate-observer/v/2.0.2 |
| @rc-component/notification | 2.1.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/notification/v/2.1.1 |
| @rc-component/overflow | 1.0.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/overflow/v/1.0.1 |
| @rc-component/pagination | 1.7.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/pagination/v/1.7.0 |
| @rc-component/picker | 1.17.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/picker/v/1.17.0 |
| @rc-component/portal | 2.2.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/portal/v/2.2.1 |
| @rc-component/progress | 1.1.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/progress/v/1.1.0 |
| @rc-component/qrcode | 2.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/qrcode/v/2.0.0 |
| @rc-component/rate | 1.0.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/rate/v/1.0.1 |
| @rc-component/resize-observer | 1.1.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/resize-observer/v/1.1.2 |
| @rc-component/segmented | 1.4.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/segmented/v/1.4.0 |
| @rc-component/select | 1.12.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/select/v/1.12.1 |
| @rc-component/slider | 1.2.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/slider/v/1.2.2 |
| @rc-component/steps | 1.2.5 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/steps/v/1.2.5 |
| @rc-component/switch | 1.0.3 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/switch/v/1.0.3 |
| @rc-component/table | 1.12.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/table/v/1.12.0 |
| @rc-component/tabs | 2.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/tabs/v/2.0.0 |
| @rc-component/tooltip | 1.5.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/tooltip/v/1.5.2 |
| @rc-component/tour | 2.4.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/tour/v/2.4.1 |
| @rc-component/tree | 1.5.3 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/tree/v/1.5.3 |
| @rc-component/tree-select | 1.19.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/tree-select/v/1.19.0 |
| @rc-component/trigger | 3.10.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/trigger/v/3.10.1 |
| @rc-component/upload | 1.1.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/upload/v/1.1.1 |
| @rc-component/util | 1.14.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/util/v/1.14.1 |
| @rc-component/virtual-list | 1.6.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/@rc-component/virtual-list/v/1.6.0 |
| @types/node | 24.19.4 | MIT | Khai báo kiểu cho các API của Node.js | https://www.npmjs.com/package/@types/node/v/24.19.4 |
| antd | 6.7.2 | MIT | Thành phần giao diện như bảng, form, menu và hộp thoại | https://www.npmjs.com/package/antd/v/6.7.2 |
| brotli | 2.2.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/brotli/v/2.2.0 |
| centrifuge | 5.8.0 | MIT | Kết nối Centrifugo để nhận thông báo và cập nhật tức thời | https://www.npmjs.com/package/centrifuge/v/5.8.0 |
| clsx | 2.1.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/clsx/v/2.1.1 |
| compute-scroll-into-view | 3.2.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/compute-scroll-into-view/v/3.2.2 |
| csstype | 3.2.4 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/csstype/v/3.2.4 |
| dayjs | 1.11.23 | MIT | Định dạng ngày giờ theo tiếng Việt cho các thành phần của Ant Design | https://www.npmjs.com/package/dayjs/v/1.11.23 |
| dfa | 2.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/dfa/v/2.0.0 |
| events | 3.3.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/events/v/3.3.0 |
| fflate | 0.8.3 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/fflate/v/0.8.3 |
| fontkit | 3.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/fontkit/v/3.0.0 |
| graceful-fs | 4.2.12 | BlueOak-1.0.0 | Phụ thuộc gián tiếp | https://www.npmjs.com/package/graceful-fs/v/4.2.12 |
| is-mobile | 5.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/is-mobile/v/5.0.0 |
| json2mq | 0.2.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/json2mq/v/0.2.0 |
| keycloak-js | 26.2.5 | Apache-2.0 | Đăng nhập bằng Keycloak theo luồng Authorization Code với PKCE | https://www.npmjs.com/package/keycloak-js/v/26.2.5 |
| linebreak | 2.1.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/linebreak/v/2.1.0 |
| long | 5.3.2 | Apache-2.0 | Phụ thuộc gián tiếp | https://www.npmjs.com/package/long/v/5.3.2 |
| marked | 18.4.0 | MIT | Đổi các trang hướng dẫn sử dụng viết bằng Markdown thành HTML để hiện trong ứng dụng | https://www.npmjs.com/package/marked/v/18.4.0 |
| node-int64 | 0.4.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/node-int64/v/0.4.0 |
| pdfkit | 0.21.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/pdfkit/v/0.21.0 |
| pdfmake | 0.3.15 | MIT | Tạo file PDF Mẫu 01 và Mẫu 02 trong trình duyệt và trong lệnh tạo dữ liệu mẫu | https://www.npmjs.com/package/pdfmake/v/0.3.15 |
| png-js | 3.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/png-js/v/3.0.0 |
| protobufjs | 7.6.6 | BSD-3-Clause | Phụ thuộc gián tiếp | https://www.npmjs.com/package/protobufjs/v/7.6.6 |
| react | 19.3.1 | MIT | Thư viện dựng giao diện | https://www.npmjs.com/package/react/v/19.3.1 |
| react-dom | 19.3.1 | MIT | Hiển thị giao diện React trong trình duyệt | https://www.npmjs.com/package/react-dom/v/19.3.1 |
| react-is | 19.3.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/react-is/v/19.3.1 |
| read-excel-file | 9.3.20 | MIT | Đọc file Excel danh mục sản phẩm và sổ đăng ký văn bản đi ngay trong trình duyệt | https://www.npmjs.com/package/read-excel-file/v/9.3.20 |
| restructure | 3.0.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/restructure/v/3.0.2 |
| sax | 1.6.1 | BlueOak-1.0.0 | Phụ thuộc gián tiếp | https://www.npmjs.com/package/sax/v/1.6.1 |
| saxen | 11.2.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/saxen/v/11.2.0 |
| scheduler | 0.28.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/scheduler/v/0.28.0 |
| scroll-into-view-if-needed | 3.2.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/scroll-into-view-if-needed/v/3.2.1 |
| string-convert | 0.2.1 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/string-convert/v/0.2.1 |
| stylis | 4.4.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/stylis/v/4.4.0 |
| throttle-debounce | 5.0.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/throttle-debounce/v/5.0.2 |
| undici-types | 7.24.6 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/undici-types/v/7.24.6 |
| unicode-properties | 2.0.2 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/unicode-properties/v/2.0.2 |
| unicode-trie | 3.0.0 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/unicode-trie/v/3.0.0 |
| unzipper-esm | 0.13.3 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/unzipper-esm/v/0.13.3 |
| worker-f | 0.1.25 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/worker-f/v/0.1.25 |
| write-excel-file | 4.1.1 | MIT | Tạo file Excel mẫu của danh mục sản phẩm và của sổ đăng ký văn bản đi | https://www.npmjs.com/package/write-excel-file/v/4.1.1 |
| xmldoc | 2.0.3 | MIT | Phụ thuộc gián tiếp | https://www.npmjs.com/package/xmldoc/v/2.0.3 |

## Công cụ phát triển

Các công cụ này chỉ dùng khi phát triển và khi chạy CI. Chúng không được cài đặt cùng ứng dụng. Bảng liệt kê công cụ khai báo trực tiếp trong `package.json` và công cụ `reuse` được cài bằng pip. Phụ thuộc gián tiếp của các công cụ npm nằm trong `package-lock.json`.

| Công cụ | Phiên bản | Giấy phép | Mô tả | Nguồn |
|---|---|---|---|---|
| @types/pdfmake | 0.3.5 | MIT | Khai báo kiểu cho thư viện pdfmake | https://www.npmjs.com/package/@types/pdfmake/v/0.3.5 |
| @types/pg | 8.23.1 | MIT | Khai báo kiểu cho thư viện pg | https://www.npmjs.com/package/@types/pg/v/8.23.1 |
| @types/react | 19.3.3 | MIT | Khai báo kiểu cho React | https://www.npmjs.com/package/@types/react/v/19.3.3 |
| @types/react-dom | 19.3.0 | MIT | Khai báo kiểu cho React DOM | https://www.npmjs.com/package/@types/react-dom/v/19.3.0 |
| @vitejs/plugin-react | 6.3.0 | MIT | Plugin của Vite để build mã React | https://www.npmjs.com/package/@vitejs/plugin-react/v/6.3.0 |
| pg | 8.23.1 | MIT | Kết nối PostgreSQL trong unit test của các file SQL | https://www.npmjs.com/package/pg/v/8.23.1 |
| reuse | 6.3.0 | Apache-2.0 AND CC0-1.0 AND CC-BY-SA-4.0 AND GPL-3.0-or-later | Kiểm tra thông tin giấy phép của mọi file | https://pypi.org/project/reuse/6.3.0/ |
| typescript | 7.0.2 | Apache-2.0 | Kiểm tra kiểu của mã TypeScript | https://www.npmjs.com/package/typescript/v/7.0.2 |
| vite | 8.4.0 | MIT | Build giao diện ra thư mục ui | https://www.npmjs.com/package/vite/v/8.4.0 |

## Hình ảnh

File `web/public/trong-dong.webp` là hoa văn mặt trống đồng Đông Sơn mờ dưới nền trang cổng. File được dẫn xuất từ file `Trống đồng Đông Sơn.svg` do Tom Mai vẽ và phát hành theo CC0-1.0 trên Wikimedia Commons. Bản dẫn xuất bỏ nền trắng, đổi nét sang màu trắng và chuyển thành ảnh WebP rộng 1100 px.

| Hình | Giấy phép | Mô tả | Nguồn |
|---|---|---|---|
| trong-dong.webp | CC0-1.0 | Hoa văn mặt trống đồng Đông Sơn của trang cổng | https://commons.wikimedia.org/wiki/File:Tr%E1%BB%91ng_%C4%91%E1%BB%93ng_%C4%90%C3%B4ng_S%C6%A1n.svg |

## Quy tắc về giấy phép

- Mỗi thư viện và công cụ giữ nguyên giấy phép gốc.
- Thư viện đi kèm ứng dụng chỉ được dùng các giấy phép 0BSD, Apache-2.0, BlueOak-1.0.0, BSD-2-Clause, BSD-3-Clause, ISC, MIT và OFL-1.1.
- Công cụ phát triển được dùng thêm CC-BY-SA-4.0, CC0-1.0, GPL-3.0-or-later và MPL-2.0. Các công cụ này không được phân phối cùng ứng dụng nên không ảnh hưởng đến giấy phép Apache-2.0 của ứng dụng.
- Giấy phép OFL-1.1 chỉ được dùng cho phông chữ. Giấy phép này cho phép đóng gói phông chữ cùng phần mềm.
- Hình ảnh lấy từ nơi khác chỉ được dùng giấy phép CC0-1.0. Giấy phép này không đặt điều kiện nào khi dùng lại hay sửa hình.
- Lệnh `npm run deps -- --check` báo lỗi khi gặp giấy phép khác, khi thư viện khai báo trực tiếp chưa có mô tả hoặc khi file này lệch với lock file. Lệnh cũng báo lỗi khi CI hoặc CONTRIBUTING.md cài `reuse` khác phiên bản trong bảng.
- Ứng dụng không sao chép và không sửa mã nguồn của dự án khác.
