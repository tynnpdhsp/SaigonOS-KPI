// SPDX-License-Identifier: Apache-2.0
import { App as AntApp, ConfigProvider } from "antd";
import viVN from "antd/locale/vi_VN";
import dayjs from "dayjs";
import "dayjs/locale/vi";
import { type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { DirectoryContext, loadDirectory, UnlinkedError } from "./app/directory";
import { currentPath } from "./app/routes";
import { StartProblem } from "./layout/StartProblem";
import { Guide } from "./pages/Guide";
import { Portal } from "./pages/Portal";
import { hasAppRole, roles, start } from "./services/auth";
import { connect } from "./services/realtime";
import "./styles/global.css";
import { theme } from "./styles/theme";
import { isGuidePath } from "./utils/guide";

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
  if (!window.isSecureContext) {
    render(<StartProblem kind="insecure" />);
    return;
  }
  const path = currentPath();
  const guide = isGuidePath(path);
  const signedIn = await start(path === "" || guide);
  if (guide) {
    render(<Guide signedIn={signedIn} />);
    return;
  }
  if (!signedIn) {
    render(<Portal />);
    return;
  }
  if (!hasAppRole()) {
    render(<StartProblem kind="role" />);
    return;
  }
  const directory = await loadDirectory();
  connect(roles().filter((role) => role === "kpi.to-chuc-can-bo" || role === "kpi.lanh-dao"));
  render(
    <DirectoryContext.Provider value={directory}>
      <App />
    </DirectoryContext.Provider>,
  );
}

boot().catch((error: Error) => {
  render(error instanceof UnlinkedError ? <StartProblem kind="unlinked" /> : <StartProblem kind="error" message={error.message} />);
});
