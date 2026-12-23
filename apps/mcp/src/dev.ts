import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createLogger, type TleStore } from "@solar/worker-kit";
import { createApp } from "./app";
import type { Bindings } from "./types/env";
import { mountMcpPreview } from "../preview/mount";
import { watchWidget } from "../scripts/embed-widget.mjs";

// Local Node entry (`pnpm dev`): the same Hono app as the Worker, for hosts where `wrangler
// dev` cannot run (doc 01). The KV binding is replaced by a gitignored file cache.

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
// Dev only: the fake MCP Apps host, and re-embedding the widget when `build:widget`
// rebuilds it; tsx watch then restarts on the regenerated module.
mountMcpPreview(app);
// Dev only: the widget's assets, from the site's public/ folder with the CORS header that
// apps/web/public/_headers gives them in production. In production they come from the same
// origin (the API Worker's assets); here the widget's asset base is this server.
for (const path of ["/textures/*", "/models/*"]) {
  app.use(path, async (c, next) => {
    await next();
    c.res.headers.set("access-control-allow-origin", "*");
  });
  app.use(path, serveStatic({ root: "../web/public" }));
}
watchWidget();
// Loopback only: the dev server is never reachable from the network.
serve({ fetch: (request) => app.fetch(request, env), hostname: "127.0.0.1", port: 3002 }, () => {
  logger.info("MCP listening on http://127.0.0.1:3002/mcp (widget preview: /mcp/preview)");
});
