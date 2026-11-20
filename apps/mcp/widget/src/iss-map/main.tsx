import "../zodJitless";
import React from "react";
import ReactDOM from "react-dom/client";
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import { DEFAULT_LOCALE, resolveLocale } from "@solar/body-card";
import { IssMap, type IssMapState } from "./IssMap";
import { issMapState, parseWhereIsIssResult, tleOf } from "./issMapResult";
import "./issMap.css";

const container = document.getElementById("root");
if (!container) throw new Error("missing #root");
const root = ReactDOM.createRoot(container);

const app = new App({ name: "solar-3d ISS map", version: __APP_VERSION__ });

let state: IssMapState = {
  result: null,
  loading: true,
  error: null,
  locale: DEFAULT_LOCALE,
  fullscreen: false,
};

function update(patch: Partial<IssMapState>): void {
  state = { ...state, ...patch };
  document.documentElement.lang = state.locale;
  root.render(
    <React.StrictMode>
      <IssMap state={state} openLink={openLink} />
    </React.StrictMode>,
  );
}

function openLink(url: string): void {
  void app.openLink({ url });
}

interface ToolResultLike {
  isError?: boolean;
  structuredContent?: unknown;
  content?: unknown;
}

/** First text block of a tool result (the error message of a failed call). */
function firstText(result: ToolResultLike): string {
  if (!Array.isArray(result.content)) return "";
  for (const block of result.content as unknown[]) {
    if (typeof block === "object" && block !== null && "text" in block) {
      const text = (block as { text: unknown }).text;
      if (typeof text === "string") return text;
    }
  }
  return "";
}

function applyResult(result: ToolResultLike): void {
  const parsed = result.isError === true ? null : parseWhereIsIssResult(result.structuredContent);
  if (parsed === null) {
    update({ loading: false, error: firstText(result) });
    return;
  }
  update({ result: parsed, loading: false, error: null });
}

// While the map follows the ISS live, tell the model where it is now once a minute. The
// host keeps only the latest context and sends it with the next user message, so this
// never adds anything to the conversation by itself.
const CONTEXT_EVERY_MS = 60_000;
window.setInterval(() => {
  const result = state.result;
  if (result === null || !result.live || document.hidden) return;
  const { point } = issMapState(tleOf(result), Date.now());
  void app.updateModelContext({
    content: [
      {
        type: "text",
        text:
          `The where_is_iss map widget follows the ISS live. At ${new Date().toISOString()} ` +
          `it is over latitude ${point.latitudeDeg.toFixed(2)}°, longitude ` +
          `${point.longitudeDeg.toFixed(2)}° (east positive).`,
      },
    ],
  });
}, CONTEXT_EVERY_MS);

function applyHostContext(ctx: McpUiHostContext): void {
  if (ctx.theme !== undefined) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables !== undefined) applyHostStyleVariables(ctx.styles.variables);
  const patch: Partial<IssMapState> = {};
  if (ctx.displayMode !== undefined) patch.fullscreen = ctx.displayMode === "fullscreen";
  if (ctx.locale !== undefined) patch.locale = resolveLocale(ctx.locale);
  if (Object.keys(patch).length > 0) update(patch);
}

app.addEventListener("hostcontextchanged", applyHostContext);
app.addEventListener("toolinput", () => update({ loading: true, error: null }));
app.addEventListener("toolresult", (params) => applyResult(params));
app.addEventListener("toolcancelled", () => update({ loading: false }));

update({});
void app.connect().then(() => {
  const ctx = app.getHostContext();
  if (ctx !== undefined) applyHostContext(ctx);
});
