// SPDX-License-Identifier: Apache-2.0
import { App as AntApp, Button, ConfigProvider, Result } from "antd";
import viVN from "antd/locale/vi_VN";
import dayjs from "dayjs";
import "dayjs/locale/vi";
import { type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { DirectoryContext, loadDirectory } from "./app/directory";
import { logout, start } from "./services/auth";
import { connect } from "./services/realtime";
import "./styles/global.css";
import { theme } from "./styles/theme";

dayjs.locale("vi");
const root = createRoot(document.getElementById("root")!);

function render(content: ReactNode) {
  root.render(
    <StrictMode>
      <ConfigProvider locale={viVN} theme={theme}>
        <AntApp>{content}</AntApp>
      </ConfigProvider>
    </StrictMode>,
  );
}

async function boot() {
  await start();
  const directory = await loadDirectory();
  connect();
  render(
    <DirectoryContext.Provider value={directory}>
      <App />
    </DirectoryContext.Provider>,
  );
}

boot().catch((error: Error) => {
  render(
    <Result
      status="warning"
      title="Không mở được ứng dụng"
      subTitle={error.message}
      extra={<Button onClick={logout}>Đăng xuất</Button>}
    />,
  );
});
