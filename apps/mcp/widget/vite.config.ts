import { createRequire } from "module";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

const _require = createRequire(import.meta.url);
const { version } = _require("../package.json") as { version: string };

/** The widgets, one entry page each; `vite build --mode <name>` builds one of them. */
const WIDGETS = ["body-viewer", "iss-map"];

/**
 * The MCP App views (`show_body`'s body viewer, `where_is_iss`'s ISS map), each built as one
 * self-contained HTML file (JS and CSS inline) that the Worker serves as a ui:// resource.
 * vite-plugin-singlefile inlines one entry per build, hence one build per widget; the first
 * (body-viewer, the default mode) empties dist/.
 */
export default defineConfig(({ mode }) => {
  const widget = WIDGETS.includes(mode) ? mode : "body-viewer";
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
      emptyOutDir: widget === "body-viewer",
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
