// Gate of `pnpm run deploy` (doc 01 — Deployment), run before anything is built or sent: the
// deploy is manual, from a workstation and without CI, so this is what guarantees that
// production only gets a committed and checked state. Called explicitly by the `deploy` script
// (not a pre hook, which a pnpm setting can turn off) and deliberately without a bypass flag.
// Offline: it never fetches, so origin/master is the one of the last fetch or push.
//
// Usage: node scripts/check-deploy.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BRANCH = "master";
/** Root scripts that must pass, the quickest first. */
const CHECKS = ["format:check", "lint", "typecheck", "test"];

export const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });

/** Why this git state cannot be deployed (empty when it can). */
export function gitProblems({ branch, status }) {
  const problems = [];
  if (branch !== BRANCH) problems.push(`on branch "${branch}", deploy only from "${BRANCH}"`);
  if (status !== "") problems.push(`the git tree is not clean:\n${status.trimEnd()}`);
  return problems;
}

export function readGitState() {
  return {
    // "HEAD" when detached.
    branch: git("rev-parse", "--abbrev-ref", "HEAD").trim(),
    // Explicit, so that a user setting cannot hide the untracked files.
    status: git("status", "--porcelain", "--untracked-files=all"),
  };
}

export function fail(message) {
  console.error(`\ndeploy stopped, nothing was sent: ${message}`);
  process.exit(1);
}

/** A warning only: origin/master may be stale, and pushing is not a condition to deploy. */
function warnIfNotPushed() {
  let remote;
  try {
    remote = git("rev-parse", "--verify", "--quiet", `refs/remotes/origin/${BRANCH}`);
  } catch {
    return; // no such remote branch
  }
  if (remote !== git("rev-parse", "HEAD")) {
    console.warn(`check-deploy: warning, ${BRANCH} differs from the last known origin/${BRANCH}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = gitProblems(readGitState());
  if (problems.length > 0) fail(problems.join("\n"));
  for (const check of CHECKS) {
    const { status } = spawnSync("pnpm", ["run", check], { cwd: ROOT, stdio: "inherit" });
    if (status !== 0) fail(`pnpm ${check} failed`);
  }
  warnIfNotPushed();
  console.log("check-deploy: clean tree on master, all checks passed");
}
