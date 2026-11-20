// Fake MCP Apps host for local development (served by `pnpm dev` at /mcp/preview,
// never deployed). It does what a real host does, with the ext-apps AppBridge:
// MCP client on /mcp → tools/call show_body → resources/read of the tool's ui://
// resource → sandboxed iframe under the CSP the resource declares → tool input and
// result sent to the widget. Every event is logged to the console and the page log.
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import {
  AppBridge,
  PostMessageTransport,
  type McpUiResourceCsp,
  type McpUiResourceMeta,
} from "@modelcontextprotocol/ext-apps/app-bridge";

const TOOL = "show_body";
const HOST_INFO = { name: "solar-3d-preview-host", version: "1.0.0" };

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const frameBox = $<HTMLDivElement>("frame");
const logBox = $<HTMLPreElement>("log");
const bodySelect = $<HTMLSelectElement>("body");
const langSelect = $<HTMLSelectElement>("lang");
const dateInput = $<HTMLInputElement>("date");
const widthSelect = $<HTMLSelectElement>("width");

function log(kind: string, detail?: unknown): void {
  const line = detail === undefined ? kind : `${kind} ${JSON.stringify(detail)}`;
  console.log(`[host] ${line}`);
  logBox.textContent = `${new Date().toISOString().slice(11, 19)} ${line}\n${logBox.textContent ?? ""}`;
}

/** The CSP a host derives from `_meta.ui.csp`: nothing beyond inline code unless declared. */
function cspFor(csp: McpUiResourceCsp | undefined): string {
  const res = (csp?.resourceDomains ?? []).join(" ");
  const connect = (csp?.connectDomains ?? []).join(" ");
  return [
    "default-src 'none'",
    `script-src 'unsafe-inline' ${res}`,
    `style-src 'unsafe-inline' ${res}`,
    `img-src data: blob: ${res}`,
    `font-src data: ${res}`,
    `media-src data: blob: ${res}`,
    `connect-src ${connect || "'none'"}`,
  ].join("; ");
}

function withCsp(html: string, policy: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + meta) : meta + html;
}

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const client = new Client(HOST_INFO);
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", location.href)));
  log("connected", { server: client.getServerVersion()?.name });

  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === TOOL);
  const ui = tool?._meta?.["ui"] as { resourceUri?: string } | undefined;
  if (tool === undefined || ui?.resourceUri === undefined) throw new Error(`${TOOL} has no UI`);
  log("tool", { name: tool.name, resourceUri: ui.resourceUri });

  const props = tool.inputSchema.properties as Record<string, { enum?: string[] }> | undefined;
  const fill = (select: HTMLSelectElement, values: string[] | undefined, chosen: string | null) => {
    for (const v of values ?? []) select.add(new Option(v, v, false, v === chosen));
  };
  fill(bodySelect, props?.["bodyId"]?.enum, params.get("body") ?? "mars");
  fill(langSelect, props?.["lang"]?.enum, params.get("lang") ?? "fr");
  widthSelect.value = params.get("width") ?? "wide";
  dateInput.value = params.get("date") ?? "";

  const read = await client.readResource({ uri: ui.resourceUri });
  const content = read.contents[0];
  if (content === undefined || !("text" in content)) throw new Error("widget resource has no text");
  const meta = (content._meta?.["ui"] ?? {}) as McpUiResourceMeta;
  const policy = cspFor(meta.csp);
  log("resource", { mimeType: content.mimeType, bytes: content.text.length, csp: policy });

  const iframe = document.createElement("iframe");
  iframe.sandbox.add("allow-scripts"); // no allow-same-origin: opaque origin, like real hosts
  iframe.title = "widget";
  const applyWidth = () => (frameBox.dataset["width"] = widthSelect.value);
  applyWidth();
  frameBox.append(iframe);

  const bridge = new AppBridge(
    client,
    HOST_INFO,
    { openLinks: {}, serverTools: {}, logging: {} },
    {
      hostContext: {
        theme: "dark",
        displayMode: "inline",
        availableDisplayModes: ["inline", "fullscreen"],
        locale: langSelect.value,
        platform: "web",
      },
    },
  );
  bridge.onsizechange = ({ width, height }) => {
    log("size-changed", { width, height });
    if (height !== undefined) iframe.style.height = `${height}px`;
  };
  bridge.onopenlink = async (p) => (log("open-link", p), {});
  bridge.onrequestdisplaymode = async (p) => (log("request-display-mode", p), { mode: p.mode });
  bridge.onmessage = async (p) => (log("message", p), {});
  bridge.onloggingmessage = (p) => log("app-log", p);

  let ready: () => void = () => {};
  const initialized = new Promise<void>((resolve) => (ready = resolve));
  bridge.oninitialized = () => {
    log("initialized", bridge.getAppVersion());
    ready();
  };

  // Listen before loading: the widget sends ui/initialize as soon as its script runs.
  // The iframe's WindowProxy is the same before and after the srcdoc navigation.
  const win = iframe.contentWindow;
  if (win === null) throw new Error("iframe has no window");
  await bridge.connect(new PostMessageTransport(win, win));
  iframe.srcdoc = withCsp(content.text, policy);
  await initialized;

  const call = async (): Promise<void> => {
    const date = dateInput.value.trim();
    const args = {
      bodyId: bodySelect.value,
      lang: langSelect.value,
      ...(date === "" ? {} : { date }),
    };
    await bridge.sendToolInput({ arguments: args });
    const result = await client.callTool({ name: TOOL, arguments: args });
    log("tool-result", { args, isError: result.isError ?? false });
    await bridge.sendToolResult(result as Parameters<AppBridge["sendToolResult"]>[0]);
  };
  $<HTMLButtonElement>("call").addEventListener("click", () => void call().catch(fail));
  widthSelect.addEventListener("change", applyWidth);
  await call();
  document.body.dataset["ready"] = "true"; // for headless checks
}

function fail(err: unknown): void {
  log("error", err instanceof Error ? err.message : String(err));
  document.body.dataset["ready"] = "error";
}

main().catch(fail);
