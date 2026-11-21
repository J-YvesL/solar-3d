import { createRequire } from "module";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const _require = createRequire(import.meta.url);
const { version } = _require("./package.json") as { version: string };

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  // Loopback only, like the API dev server it proxies to.
  server: { host: "127.0.0.1", proxy: { "/api": "http://127.0.0.1:3001" } },
  test: {
    environment: "node",
  },
});
