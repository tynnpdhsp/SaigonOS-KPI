// SPDX-License-Identifier: Apache-2.0
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

export default defineConfig({
  root: "web",
  base: "/apps/kpi/",
  plugins: [react(), { name: "app-version", transformIndexHtml: (html) => html.replaceAll("%APP_VERSION%", version) }],
  define: {
    "import.meta.env.VITE_APP_VERSION": JSON.stringify(version),
  },
  build: {
    outDir: "../ui",
    emptyOutDir: true,
    license: { fileName: "licenses.md" },
    chunkSizeWarningLimit: 2000,
  },
});
