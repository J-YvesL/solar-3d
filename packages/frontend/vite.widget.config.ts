import { createRequire } from "module";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

const _require = createRequire(import.meta.url);
const { version } = _require("./package.json") as { version: string };

/**
 * Second build of the frontend: the MCP App view of `show_body`, as one self-contained HTML
 * file (JS and CSS inline) that the Worker serves as the ui:// resource.
 */
export default defineConfig({
  root: fileURLToPath(new URL("./src/widget", import.meta.url)),
  plugins: [react(), viteSingleFile()],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  // ext-apps logs every postMessage with console.debug; drop those calls from the bundle.
  esbuild: { pure: ["console.debug"] },
  build: {
    outDir: fileURLToPath(new URL("./dist-widget", import.meta.url)),
    emptyOutDir: true,
    rollupOptions: {
      input: fileURLToPath(new URL("./src/widget/body-viewer.html", import.meta.url)),
      // zod's sources have comments that mention `@__PURE__` in prose; Rollup flags them as
      // misplaced annotations and drops the comments (no effect on the output). Silence only
      // that warning, only for zod.
      onwarn(warning, warn) {
        if (warning.code === "INVALID_ANNOTATION" && warning.id?.includes("/zod/")) return;
        warn(warning);
      },
    },
  },
});
