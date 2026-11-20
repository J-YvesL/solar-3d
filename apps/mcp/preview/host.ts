// Fake MCP Apps host for local development (served by `pnpm dev` at /mcp/preview,
// never deployed). It does what a real host does, with the ext-apps AppBridge:
// MCP client on /mcp → tools/call show_body (or ?tool=where_is_iss) → resources/read of the tool's ui://
// resource → sandboxed iframe under the CSP the resource declares → tool input and
// result sent to the widget. Every event is logged to the console and the page log.
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import {
  AppBridge,
  PostMessageTransport,
  type McpUiHostContext,
  type McpUiResourceCsp,
  type McpUiStyles,
  type McpUiResourceMeta,
} from "@modelcontextprotocol/ext-apps/app-bridge";

const TOOL = new URLSearchParams(location.search).get("tool") ?? "show_body";
const HOST_INFO = { name: "solar-3d-preview-host", version: "1.0.0" };

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const frameBox = $<HTMLDivElement>("frame");
const logBox = $<HTMLPreElement>("log");
const bodySelect = $<HTMLSelectElement>("body");
const langSelect = $<HTMLSelectElement>("lang");
const dateInput = $<HTMLInputElement>("date");
const widthSelect = $<HTMLSelectElement>("width");
const themeSelect = $<HTMLSelectElement>("theme");

/** A few host style variables, as a real host would send them for each theme. */
const STYLE_VARIABLES = {
  light: { "--color-text-secondary": "#5f5e5a", "--color-background-secondary": "#f0eee6" },
  dark: { "--color-text-secondary": "#a6a39a", "--color-background-secondary": "#262624" },
} as const;
const FULLSCREEN_HEIGHT = 640;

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
  // where_is_iss has no lang: the list then only sets the host locale.
  fill(
    langSelect,
    props?.["lang"]?.enum ?? ["en", "fr", "es", "it", "de"],
    params.get("lang") ?? "fr",
  );
  widthSelect.value = params.get("width") ?? "wide";
  themeSelect.value = params.get("theme") === "light" ? "light" : "dark";
  const theme = () => (themeSelect.value === "light" ? "light" : "dark");
  document.body.dataset["theme"] = theme();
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

  // The host context is kept here: setHostContext takes the whole object and sends the diff.
  let hostContext: McpUiHostContext = {
    theme: theme(),
    styles: { variables: STYLE_VARIABLES[theme()] as McpUiStyles },
    displayMode: "inline",
    availableDisplayModes: ["inline", "fullscreen"],
    locale: langSelect.value,
    platform: "web",
  };
  const bridge = new AppBridge(
    client,
    HOST_INFO,
    { openLinks: {}, serverTools: {}, logging: {}, updateModelContext: {} },
    { hostContext },
  );
  const changeContext = (patch: McpUiHostContext) => {
    hostContext = { ...hostContext, ...patch };
    bridge.setHostContext(hostContext);
  };
  let mode: "inline" | "fullscreen" = "inline";
  bridge.onsizechange = ({ width, height }) => {
    log("size-changed", { width, height });
    if (height !== undefined && mode === "inline") iframe.style.height = `${height}px`;
  };
  bridge.onopenlink = async (p) => (log("open-link", p), {});
  bridge.onupdatemodelcontext = async (p) => (log("update-model-context", p), {});
  const setMode = (next: "inline" | "fullscreen") => {
    mode = next;
    frameBox.dataset["mode"] = next;
    if (next === "fullscreen") iframe.style.height = `${FULLSCREEN_HEIGHT}px`;
    changeContext({
      displayMode: next,
      containerDimensions:
        next === "fullscreen"
          ? { height: FULLSCREEN_HEIGHT, maxWidth: 960 }
          : { maxHeight: 2000, maxWidth: 720 },
    });
    log("display-mode", { mode: next });
  };
  bridge.onrequestdisplaymode = async (p) => {
    log("request-display-mode", p);
    if (p.mode === "inline" || p.mode === "fullscreen") setMode(p.mode);
    return { mode };
  };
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
  // The widget's own tools/call (a moon click): connect() installs a plain forwarder to the
  // server; this one also logs it. Clearing first avoids ext-apps' "handler replaced" warning.
  bridge.oncalltool = undefined;
  bridge.oncalltool = async (p) => {
    log("app-call-tool", { name: p.name, arguments: p.arguments });
    return (await client.callTool(p)) as Awaited<ReturnType<NonNullable<AppBridge["oncalltool"]>>>;
  };
  iframe.srcdoc = withCsp(content.text, policy);
  await initialized;

  const call = async (): Promise<void> => {
    const date = dateInput.value.trim();
    const args =
      TOOL === "show_body"
        ? { bodyId: bodySelect.value, lang: langSelect.value, ...(date === "" ? {} : { date }) }
        : date === ""
          ? {}
          : { date };
    await bridge.sendToolInput({ arguments: args });
    const result = await client.callTool({ name: TOOL, arguments: args });
    log("tool-result", { args, isError: result.isError ?? false });
    await bridge.sendToolResult(result as Parameters<AppBridge["sendToolResult"]>[0]);
  };
  $<HTMLButtonElement>("call").addEventListener("click", () => void call().catch(fail));
  $<HTMLButtonElement>("fullscreen").addEventListener("click", () =>
    setMode(mode === "inline" ? "fullscreen" : "inline"),
  );
  themeSelect.addEventListener("change", () => {
    document.body.dataset["theme"] = theme();
    changeContext({
      theme: theme(),
      styles: { variables: STYLE_VARIABLES[theme()] as McpUiStyles },
    });
    log("theme", { theme: theme() });
  });
  widthSelect.addEventListener("change", applyWidth);
  await call();
  document.body.dataset["ready"] = "true"; // for headless checks
}

function fail(err: unknown): void {
  log("error", err instanceof Error ? err.message : String(err));
  document.body.dataset["ready"] = "error";
}

main().catch(fail);
