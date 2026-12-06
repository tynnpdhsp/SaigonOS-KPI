// SPDX-License-Identifier: Apache-2.0
import { readFileSync, writeFileSync } from "node:fs";

const OUTPUT = "DEPENDENCIES.md";
const TAG = ["SPDX", "License", "Identifier"].join("-");
const LIBRARY_LICENSES = ["0BSD", "Apache-2.0", "BlueOak-1.0.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "MIT", "OFL-1.1"];
const TOOL_LICENSES = [...LIBRARY_LICENSES, "CC-BY-SA-4.0", "CC0-1.0", "GPL-3.0-or-later", "MPL-2.0"];
const DESCRIPTIONS: Record<string, string> = {
  "@ant-design/icons": "Biểu tượng dạng nét của Ant Design",
  "@expo-google-fonts/tinos":
    "Phông chữ Tinos của phiếu PDF Mẫu 01 và Mẫu 02, đủ chữ tiếng Việt, cùng độ rộng chữ với Times New Roman",
  "@types/node": "Khai báo kiểu cho các API của Node.js",
  "@types/pdfmake": "Khai báo kiểu cho thư viện pdfmake",
  "@types/pg": "Khai báo kiểu cho thư viện pg",
  "@types/react": "Khai báo kiểu cho React",
  "@types/react-dom": "Khai báo kiểu cho React DOM",
  "@vitejs/plugin-react": "Plugin của Vite để build mã React",
  antd: "Thành phần giao diện như bảng, form, menu và hộp thoại",
  centrifuge: "Kết nối Centrifugo để nhận thông báo và cập nhật tức thời",
  dayjs: "Định dạng ngày giờ theo tiếng Việt cho các thành phần của Ant Design",
  "keycloak-js": "Đăng nhập bằng Keycloak theo luồng Authorization Code với PKCE",
  marked: "Đổi các trang hướng dẫn sử dụng viết bằng Markdown thành HTML để hiện trong ứng dụng",
  pdfmake: "Tạo file PDF Mẫu 01 và Mẫu 02 trong trình duyệt và trong lệnh tạo dữ liệu mẫu",
  pg: "Kết nối PostgreSQL trong unit test của các file SQL",
  react: "Thư viện dựng giao diện",
  "react-dom": "Hiển thị giao diện React trong trình duyệt",
  "read-excel-file": "Đọc file Excel danh mục sản phẩm và sổ đăng ký văn bản đi ngay trong trình duyệt",
  typescript: "Kiểm tra kiểu của mã TypeScript",
  vite: "Build giao diện ra thư mục ui",
  "write-excel-file": "Tạo file Excel mẫu của danh mục sản phẩm và của sổ đăng ký văn bản đi",
};

const PIP_TOOLS = [
  {
    name: "reuse",
    version: "6.3.0",
    license: "Apache-2.0 AND CC0-1.0 AND CC-BY-SA-4.0 AND GPL-3.0-or-later",
    description: "Kiểm tra thông tin giấy phép của mọi file",
    pinnedIn: [".github/workflows/ci.yml", "CONTRIBUTING.md"],
  },
];

interface LockEntry {
  version?: string;
  license?: string;
  dev?: boolean;
}

interface Row {
  name: string;
  version: string;
  license: string;
  description: string;
  source?: string;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function allowed(expression: string, licenses: string[]): boolean {
  const plain = expression.replace(/[()]/g, "");
  if (plain.includes(" AND ")) {
    return plain.split(" AND ").every((part) => licenses.includes(part.trim()));
  }
  return plain.split(" OR ").some((part) => licenses.includes(part.trim()));
}

function list(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} và ${items.at(-1)}`;
}

function table(header: string, rows: Row[]): string {
  const lines = [`| ${header} | Phiên bản | Giấy phép | Mô tả | Nguồn |`, "|---|---|---|---|---|"];
  const sorted = [...rows].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  for (const row of sorted) {
    const source = row.source ?? `https://www.npmjs.com/package/${row.name}/v/${row.version}`;
    lines.push(`| ${row.name} | ${row.version} | ${row.license} | ${row.description} | ${source} |`);
  }
  return lines.join("\n");
}

const manifest = readJson<{ dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>(
  "package.json",
);
const lock = readJson<{ packages: Record<string, LockEntry> }>("package-lock.json");
const direct = new Set([...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.devDependencies ?? {})]);
const errors: string[] = [];
const libraries: Row[] = [];
const tools: Row[] = [];

for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path) {
    continue;
  }
  const name = path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);
  const version = entry.version ?? "";
  const license = entry.license ?? "";
  if (!allowed(license, entry.dev ? TOOL_LICENSES : LIBRARY_LICENSES)) {
    errors.push(`Gói ${name} ${version} dùng giấy phép "${license || "không ghi"}" chưa được cho phép.`);
  }
  const isDirect = direct.has(name) && path === `node_modules/${name}`;
  const description = isDirect ? DESCRIPTIONS[name] : "Phụ thuộc gián tiếp";
  if (description === undefined) {
    errors.push(`Gói ${name} chưa có mô tả trong scripts/dependencies.ts.`);
  }
  const row = { name, version, license, description: description ?? "" };
  if (!entry.dev) {
    const same = libraries.find((other) => other.name === name && other.version === version);
    if (!same) {
      libraries.push(row);
    } else if (isDirect) {
      same.description = row.description;
    }
  } else if (isDirect) {
    tools.push(row);
  }
}

for (const tool of PIP_TOOLS) {
  if (!allowed(tool.license, TOOL_LICENSES)) {
    errors.push(`Công cụ ${tool.name} ${tool.version} dùng giấy phép "${tool.license}" chưa được cho phép.`);
  }
  for (const file of tool.pinnedIn) {
    if (!readFileSync(file, "utf8").includes(`${tool.name}==${tool.version}`)) {
      errors.push(`${file} không cài ${tool.name}==${tool.version} như trong scripts/dependencies.ts.`);
    }
  }
  const { name, version, license, description } = tool;
  tools.push({ name, version, license, description, source: `https://pypi.org/project/${name}/${version}/` });
}

const extra = TOOL_LICENSES.filter((license) => !LIBRARY_LICENSES.includes(license));
const toolRule =
  extra.length > 0
    ? `Công cụ phát triển được dùng thêm ${list(extra)}. Các công cụ này không được phân phối cùng ứng dụng nên không ảnh hưởng đến giấy phép Apache-2.0 của ứng dụng.`
    : "Công cụ phát triển cũng chỉ được dùng các giấy phép này.";
const text = `<!-- ${TAG}: Apache-2.0 -->
# Thư viện và gói phụ thuộc

File này liệt kê các thư viện và công cụ mà ứng dụng sử dụng. Mỗi dòng ghi phiên bản, giấy phép, mô tả và nguồn. File do lệnh \`npm run deps\` tạo ra từ \`package.json\` và \`package-lock.json\`. Không sửa trực tiếp file này.

Ứng dụng chạy trên [SaigonOS](https://github.com/tynnpdhsp/SaigonOS), một dự án dùng giấy phép Apache-2.0. Ứng dụng không đóng gói phần mềm nào của SaigonOS.

## Thư viện đi kèm ứng dụng

${
  libraries.length > 0
    ? `Các thư viện này được npm tải về và đóng gói vào giao diện khi build trên máy cài đặt, không nằm trong file release. Danh sách được lấy từ \`package-lock.json\`, kể cả phụ thuộc gián tiếp.\n\n${table("Thư viện", libraries)}`
    : "Ứng dụng chưa dùng thư viện nào."
}

## Công cụ phát triển

Các công cụ này chỉ dùng khi phát triển và khi chạy CI. Chúng không được cài đặt cùng ứng dụng. Bảng liệt kê công cụ khai báo trực tiếp trong \`package.json\` và công cụ ${list(PIP_TOOLS.map((tool) => `\`${tool.name}\``))} được cài bằng pip. Phụ thuộc gián tiếp của các công cụ npm nằm trong \`package-lock.json\`.

${table("Công cụ", tools)}

## Hình ảnh

File \`web/public/trong-dong.webp\` là hoa văn mặt trống đồng Đông Sơn mờ dưới nền trang cổng. File được dẫn xuất từ file \`Trống đồng Đông Sơn.svg\` do Tom Mai vẽ và phát hành theo CC0-1.0 trên Wikimedia Commons. Bản dẫn xuất bỏ nền trắng, đổi nét sang màu trắng và chuyển thành ảnh WebP rộng 1100 px.

| Hình | Giấy phép | Mô tả | Nguồn |
|---|---|---|---|
| trong-dong.webp | CC0-1.0 | Hoa văn mặt trống đồng Đông Sơn của trang cổng | https://commons.wikimedia.org/wiki/File:Tr%E1%BB%91ng_%C4%91%E1%BB%93ng_%C4%90%C3%B4ng_S%C6%A1n.svg |

## Quy tắc về giấy phép

- Mỗi thư viện và công cụ giữ nguyên giấy phép gốc.
- Thư viện đi kèm ứng dụng chỉ được dùng các giấy phép ${list(LIBRARY_LICENSES)}.
- ${toolRule}
- Giấy phép OFL-1.1 chỉ được dùng cho phông chữ. Giấy phép này cho phép đóng gói phông chữ cùng phần mềm.
- Hình ảnh lấy từ nơi khác chỉ được dùng giấy phép CC0-1.0. Giấy phép này không đặt điều kiện nào khi dùng lại hay sửa hình.
- Lệnh \`npm run deps -- --check\` báo lỗi khi gặp giấy phép khác, khi thư viện khai báo trực tiếp chưa có mô tả hoặc khi file này lệch với lock file. Lệnh cũng báo lỗi khi CI hoặc CONTRIBUTING.md cài ${list(PIP_TOOLS.map((tool) => `\`${tool.name}\``))} khác phiên bản trong bảng.
- Ứng dụng không sao chép và không sửa mã nguồn của dự án khác.
`;

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(OUTPUT, "utf8");
  } catch {
    current = "";
  }
  if (current !== text) {
    console.error(`${OUTPUT} lệch với lock file. Chạy npm run deps rồi commit lại.`);
    process.exit(1);
  }
  console.log(`${OUTPUT} khớp với lock file.`);
} else {
  writeFileSync(OUTPUT, text);
  console.log(`Đã tạo ${OUTPUT}.`);
}
