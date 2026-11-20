import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import type { Hono } from "hono";
import type { AppEnv } from "./env";

// Development only: mounted by src/dev.ts (Node), never by the Worker entry, so the
// preview is absent from the deployed bundle. GET /mcp/preview serves a fake MCP Apps
// host (preview/host.ts, bundled on each request so edits show on reload) that loads
// a tool's widget through /mcp. Query: ?tool=show_body|where_is_iss (default show_body)
// &body=<id>&lang=<locale>&width=wide|narrow
// &theme=dark|light&date=<ISO 8601> (optional; empty = now; an invalid date shows the
// widget's error state). The "fullscreen" button plays the host's display-mode switch.

const HOST_ENTRY = fileURLToPath(new URL("../preview/host.ts", import.meta.url));

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>solar-3d — MCP widget preview</title>
<style>
  body { margin: 0; padding: 16px; font-family: sans-serif; background: #1a1a1f; color: #ddd; }
  body[data-theme="light"] { background: #faf9f5; color: #333; }
  form { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
  #frame { border: 1px dashed #555; margin-bottom: 12px; }
  #frame[data-width="wide"] { width: 720px; }
  #frame[data-width="narrow"] { width: 360px; }
  #frame[data-mode="fullscreen"] { width: 960px; }
  #frame[data-mode="fullscreen"][data-width="narrow"] { width: 390px; }
  #frame iframe { display: block; width: 100%; height: 480px; border: 0; }
  #log { font-size: 12px; white-space: pre-wrap; max-height: 240px; overflow: auto; color: #9a9; }
</style>
</head>
<body>
<form onsubmit="return false">
  <label>body <select id="body"></select></label>
  <label>lang <select id="lang"></select></label>
  <label>width <select id="width"><option value="wide">wide</option><option value="narrow">narrow</option></select></label>
  <label>theme <select id="theme"><option value="dark">dark</option><option value="light">light</option></select></label>
  <label>date <input id="date" size="22" placeholder="now (ISO 8601)"></label>
  <button id="call" type="button">call the tool</button>
  <button id="fullscreen" type="button">fullscreen</button>
</form>
<div id="frame"></div>
<pre id="log"></pre>
<script type="module" src="/mcp/preview/host.js"></script>
</body>
</html>`;

export function mountMcpPreview(app: Hono<AppEnv>): void {
  app.get("/mcp/preview", (c) => c.html(PAGE));
  app.get("/mcp/preview/host.js", async (c) => {
    const out = await build({
      entryPoints: [HOST_ENTRY],
      bundle: true,
      format: "esm",
      platform: "browser",
      target: "es2022",
      write: false,
      logLevel: "silent",
    });
    const js = out.outputFiles[0]?.text ?? "";
    return c.body(js, 200, { "content-type": "text/javascript; charset=utf-8" });
  });
}
