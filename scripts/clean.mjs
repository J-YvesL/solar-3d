// `pnpm clean`: removes everything the workspace can rebuild — node_modules (root, apps, libs),
// build outputs, generated files and local caches — to start again from `pnpm install`.
// Committed files are never touched. `--dry-run` lists what would be removed.
//
// Usage: pnpm clean [--dry-run]
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const dryRun = process.argv.includes("--dry-run");

const packages = ["apps", "libs"].flatMap((dir) =>
  readdirSync(join(ROOT, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(dir, entry.name)),
);

const targets = [
  // Dependencies (Vite's dep cache lives in node_modules/.vite).
  "node_modules",
  ...packages.map((pkg) => join(pkg, "node_modules")),
  // Build outputs.
  "apps/web/dist",
  "apps/mcp/widget/dist",
  // Generated files (rebuilt by build:widget, embed-widget, dev, test and typecheck; openapi.json by generate:openapi).
  "apps/web/public/models/iss.glb",
  "apps/web/public/models/iss-widget.glb",
  "apps/mcp/src/resources/widgets.generated.ts",
  "apps/api/openapi.json",
  // Local caches: wrangler's state and the dev ISS TLE cache.
  ".wrangler",
  ...packages.map((pkg) => join(pkg, ".wrangler")),
  ".cache",
];

let removed = 0;
for (const target of targets) {
  const path = join(ROOT, target);
  if (!existsSync(path)) continue;
  if (!dryRun) rmSync(path, { recursive: true, force: true });
  console.log(`${dryRun ? "would remove" : "removed"} ${relative(ROOT, path)}`);
  removed++;
}
console.log(
  removed === 0
    ? "clean: nothing to remove"
    : `clean: ${removed} path(s) ${dryRun ? "to remove" : "removed"}; run pnpm install to start again`,
);
