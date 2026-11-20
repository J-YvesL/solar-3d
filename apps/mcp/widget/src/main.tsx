import "./zodJitless";
import React from "react";
import ReactDOM from "react-dom/client";
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import type { NamedBody } from "@solar/contracts";
import { DEFAULT_LOCALE, isLocale, resolveLocale } from "@solar/body-card";
import { Widget, type WidgetState } from "./Widget";
import { parseShowBodyResult } from "./showBodyResult";
import "./widget.css";

const TOOL = "show_body";

const container = document.getElementById("root");
if (!container) throw new Error("missing #root");
const root = ReactDOM.createRoot(container);

const app = new App({ name: "solar-3d body viewer", version: __APP_VERSION__ });

let state: WidgetState = {
  result: null,
  loading: true,
  error: null,
  locale: DEFAULT_LOCALE,
  fullscreen: false,
};
/** The date argument of the model's call, reused when a moon is clicked (same instant). */
let callDate: string | undefined;

function update(patch: Partial<WidgetState>): void {
  state = { ...state, ...patch };
  if (state.result !== null) document.documentElement.lang = state.result.lang;
  root.render(
    <React.StrictMode>
      <Widget state={state} openLink={openLink} selectBody={selectBody} />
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

/** Applies a show_body result, from the model's call or from a moon click. */
function applyResult(result: ToolResultLike): boolean {
  if (result.isError === true) {
    update({ loading: false, error: firstText(result) });
    return false;
  }
  const parsed = parseShowBodyResult(result.structuredContent);
  if (parsed === null) {
    update({ loading: false, error: firstText(result) });
    return false;
  }
  update({ result: parsed, loading: false, error: null });
  return true;
}

/**
 * A moon name or the back-to-parent button was clicked: call show_body through the host
 * and show that body here.
 */
function selectBody(target: NamedBody): void {
  const current = state.result;
  if (current === null || state.loading) return;
  update({ loading: true, error: null });
  const args = { bodyId: target.id, lang: current.lang, ...(callDate ? { date: callDate } : {}) };
  app
    .callServerTool({ name: TOOL, arguments: args })
    .then((result) => {
      if (!applyResult(result)) return;
      // Tell the model what the user is now looking at (sent with the next user message).
      void app.updateModelContext({
        content: [
          {
            type: "text",
            text: `The user opened ${target.name} from the ${TOOL} widget, which now shows it:\n${firstText(result)}`,
          },
        ],
      });
    })
    .catch((err: unknown) => update({ loading: false, error: String(err) }));
}

function applyHostContext(ctx: McpUiHostContext): void {
  if (ctx.theme !== undefined) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables !== undefined) applyHostStyleVariables(ctx.styles.variables);
  const patch: Partial<WidgetState> = {};
  if (ctx.displayMode !== undefined) patch.fullscreen = ctx.displayMode === "fullscreen";
  if (ctx.locale !== undefined && state.result === null) patch.locale = resolveLocale(ctx.locale);
  if (Object.keys(patch).length > 0) update(patch);
}

app.addEventListener("hostcontextchanged", applyHostContext);

// The model's call: arguments first (show the loading state), then the result. Every
// result replaces the previous one, so successive calls reuse the same view.
app.addEventListener("toolinput", (params) => {
  const args = params.arguments ?? {};
  callDate = typeof args["date"] === "string" ? args["date"] : undefined;
  const lang = args["lang"];
  update({
    loading: true,
    error: null,
    ...(typeof lang === "string" && isLocale(lang) ? { locale: lang } : {}),
  });
});
app.addEventListener("toolresult", (params) => void applyResult(params));
app.addEventListener("toolcancelled", () => update({ loading: false }));

update({});
void app.connect().then(() => {
  const ctx = app.getHostContext();
  if (ctx !== undefined) applyHostContext(ctx);
});
