import { createRequire } from "module";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import WIDGETS from "./widgets.json";

const _require = createRequire(import.meta.url);
const { version } = _require("../package.json") as { version: string };

/**
 * The MCP App views (`show_body`'s body viewer, `where_is_iss`'s ISS map), each built as one
 * self-contained HTML file (JS and CSS inline) that the Worker serves as a ui:// resource.
 * vite-plugin-singlefile inlines one entry per build, hence one build per widget
 * (`vite build --mode <name>`, run for each by scripts/build-widgets.mjs); the first of
 * widgets.json (the default mode) empties dist/.
 */
export default defineConfig(({ mode }) => {
  const first = WIDGETS[0]?.name ?? "body-viewer";
  const widget = WIDGETS.some((w) => w.name === mode) ? mode : first;
  return {
    root: fileURLToPath(new URL("./src", import.meta.url)),
    plugins: [react(), viteSingleFile()],
    define: {
      __APP_VERSION__: JSON.stringify(version),
    },
    // ext-apps logs every postMessage with console.debug; drop those calls from the bundle.
    esbuild: { pure: ["console.debug"] },
    build: {
      outDir: fileURLToPath(new URL("./dist", import.meta.url)),
      emptyOutDir: widget === first,
      rollupOptions: {
        input: fileURLToPath(new URL(`./src/${widget}.html`, import.meta.url)),
        // zod's sources have comments that mention `@__PURE__` in prose; Rollup flags them as
        // misplaced annotations and drops the comments (no effect on the output). Silence only
        // that warning, only for zod.
        onwarn(warning, warn) {
          if (warning.code === "INVALID_ANNOTATION" && warning.id?.includes("/zod/")) return;
          warn(warning);
        },
      },
    },
  };
});
