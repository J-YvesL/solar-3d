// Builds every MCP App widget listed in widget/widgets.json, one Vite build each
// (vite-plugin-singlefile inlines a single entry per build): widget/dist/<name>.html.
// The first build empties widget/dist/. Run by `pnpm --filter @solar/mcp build:widget`.
import { fileURLToPath } from "node:url";
import { build } from "vite";
import WIDGETS from "../widget/widgets.json" with { type: "json" };

const configFile = fileURLToPath(new URL("../widget/vite.config.ts", import.meta.url));
for (const { name } of WIDGETS) await build({ configFile, mode: name, logLevel: "warn" });
console.log(`build-widgets: ${WIDGETS.map((w) => w.name).join(", ")} built`);
