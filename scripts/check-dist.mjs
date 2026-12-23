// Second gate of `pnpm run deploy` (doc 01 — Deployment), after the build and before anything
// is sent: every file of apps/web/dist is published, and Vite copies there everything found in
// apps/web/public, git-ignored files included (a `notes.local` left there would go online). So
// each file must be expected. The git state is checked again, since the checks and the build
// take long enough for the tree to change under them.
//
// Usage: node scripts/check-dist.mjs (after pnpm build)
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { fail, git, gitProblems, readGitState } from "./check-deploy.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PUBLIC = "apps/web/public";
const DIST = "apps/web/dist";
/** Public files that are git-ignored on purpose (apps/web/scripts/build-models.mjs). */
const GENERATED = ["models/iss.glb", "models/iss-widget.glb"];
/** What Vite writes itself. A new asset type has to be added here; source maps never. */
const BUILT = /^(index\.html|assets\/[^/]+\.(js|css))$/;

/**
 * The files of dist that must not be published. A file coming from public/ is judged as such,
 * even under assets/: it has to be tracked by git (or be a generated model). Any other one has
 * to be a Vite output. All paths are relative to their folder.
 */
export function unexpectedFiles({ dist, publicFiles, tracked }) {
  const copied = new Set(publicFiles);
  const committed = new Set([...tracked, ...GENERATED]);
  return dist.filter(({ path, regular }) => {
    if (!regular || path.endsWith(".map")) return true;
    return copied.has(path) ? !committed.has(path) : !BUILT.test(path);
  });
}

/** Everything under `dir` but the folders, hidden files and symbolic links included. */
function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => ({
      path: relative(dir, join(entry.parentPath, entry.name)),
      regular: entry.isFile(),
    }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = gitProblems(readGitState());
  if (problems.length > 0) fail(problems.join("\n"));
  if (!existsSync(join(ROOT, DIST, "index.html"))) fail(`${DIST} is not built (no index.html)`);

  const dist = listFiles(join(ROOT, DIST));
  const unexpected = unexpectedFiles({
    dist,
    publicFiles: listFiles(join(ROOT, PUBLIC)).map(({ path }) => path),
    tracked: git("ls-files", "-z", "--", PUBLIC)
      .split("\0")
      .filter(Boolean)
      .map((path) => relative(PUBLIC, path)),
  });
  if (unexpected.length > 0) {
    const list = unexpected.map(({ path }) => `  ${DIST}/${path}`).join("\n");
    fail(
      `unexpected file(s) would be published:\n${list}\n` +
        `Remove them from ${PUBLIC} (or commit them), then run the deploy again.`,
    );
  }
  console.log(`check-dist: ${dist.length} files to publish, all expected`);
}
