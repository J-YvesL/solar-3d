import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createLogger, type TleStore } from "@solar/worker-kit";
import type { Bindings } from "./types/env";
import { createApp } from "./app";

// Local Node entry (`pnpm dev`). Serves the same Hono app as the Worker, for hosts
// where `wrangler dev` cannot run (workerd needs a 48-bit VA kernel — not the
// Raspberry Pi's). The KV binding is replaced by a gitignored file cache.

const logger = createLogger("server");
// One cache at the repo root for both dev servers, as both Workers share one KV namespace.
const CACHE_DIR = fileURLToPath(new URL("../../../.cache", import.meta.url));

const fileStore: TleStore = {
  get: (key) => readFile(join(CACHE_DIR, `${key}.json`), "utf8").catch(() => null),
  put: async (key, value) => {
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(join(CACHE_DIR, `${key}.json`), value);
  },
};

const env: Bindings = {
  ISS_TLE_OFFLINE: process.env["ISS_TLE_OFFLINE"] ?? "1",
  LOG_LEVEL: process.env["LOG_LEVEL"],
  TLE_CACHE: fileStore,
};

const app = createApp();
// Loopback only: the dev server is never reachable from the network.
serve({ fetch: (request) => app.fetch(request, env), hostname: "127.0.0.1", port: 3001 }, () => {
  logger.info("API listening on http://127.0.0.1:3001");
});
