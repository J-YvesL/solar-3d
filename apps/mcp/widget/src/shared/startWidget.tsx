import "./zodJitless";
import React, { type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import type { Locale } from "@solar/contracts";
import { resolveLocale } from "@solar/body-card";

/** What every widget keeps, whatever its tool. */
export interface BaseWidgetState {
  /** A call is in flight (the model's, before its result, or one made from the widget). */
  loading: boolean;
  /** Message of the last failed call, null when the last call succeeded. */
  error: string | null;
  /** Language of the widget's own texts. */
  locale: Locale;
  /** The host shows the widget fullscreen. */
  fullscreen: boolean;
}

/** A tool result as the host delivers it (`toolresult`, `callServerTool`). */
export interface ToolResultLike {
  isError?: boolean;
  structuredContent?: unknown;
  content?: unknown;
}

/** What a widget's own code can do once started. */
export interface WidgetHost<S extends BaseWidgetState> {
  readonly app: App;
  state(): S;
  update(patch: Partial<S>): void;
  /** Opens a URL through the host (a sandboxed view cannot open windows itself). */
  openLink(url: string): void;
  /** Applies a tool result like the model's; false when it is an error or unreadable. */
  applyResult(result: ToolResultLike): boolean;
}

export interface WidgetSpec<S extends BaseWidgetState> {
  /** App name announced to the host. */
  name: string;
  initial: S;
  /** The structuredContent as a state patch, or null when it is not this tool's result. */
  parseResult(structuredContent: unknown): Partial<S> | null;
  render(state: S, host: WidgetHost<S>): ReactNode;
  /** Page language for the current state. */
  lang(state: S): string;
  /** Whether the host's locale may still replace `state.locale`. */
  followsHostLocale(state: S): boolean;
  /** Extra state from the model's call arguments (`toolinput`), before its result. */
  onToolInput?(args: Record<string, unknown>): Partial<S>;
}

/** First text block of a tool result (the error message of a failed call). */
export function firstText(result: ToolResultLike): string {
  if (!Array.isArray(result.content)) return "";
  for (const block of result.content) {
    if (typeof block === "object" && block !== null && "text" in block) {
      const { text } = block;
      if (typeof text === "string") return text;
    }
  }
  return "";
}

/**
 * Starts an MCP App view (doc 04): React root, ext-apps `App`, host context (theme, style
 * variables, fullscreen, locale), the model's call (`toolinput` shows the loading state,
 * `toolresult` replaces the view) and the connection to the host.
 */
export function startWidget<S extends BaseWidgetState>(spec: WidgetSpec<S>): WidgetHost<S> {
  const container = document.getElementById("root");
  if (!container) throw new Error("missing #root");
  const root = ReactDOM.createRoot(container);
  const app = new App({ name: spec.name, version: __APP_VERSION__ });
  let state = spec.initial;

  function show(next: S): void {
    state = next;
    document.documentElement.lang = spec.lang(state);
    root.render(<React.StrictMode>{spec.render(state, host)}</React.StrictMode>);
  }
  /** Patches the fields every widget has (a spread over S stays an S). */
  function updateBase(patch: Partial<BaseWidgetState>): void {
    show({ ...state, ...patch });
  }

  const host: WidgetHost<S> = {
    app,
    state: () => state,
    update(patch) {
      show({ ...state, ...patch });
    },
    openLink(url) {
      void app.openLink({ url });
    },
    applyResult(result) {
      const parsed = result.isError === true ? null : spec.parseResult(result.structuredContent);
      if (parsed === null) {
        updateBase({ loading: false, error: firstText(result) });
        return false;
      }
      host.update({ ...parsed, loading: false, error: null });
      return true;
    },
  };

  function applyHostContext(ctx: McpUiHostContext): void {
    if (ctx.theme !== undefined) applyDocumentTheme(ctx.theme);
    if (ctx.styles?.variables !== undefined) applyHostStyleVariables(ctx.styles.variables);
    const patch: Partial<BaseWidgetState> = {};
    if (ctx.displayMode !== undefined) patch.fullscreen = ctx.displayMode === "fullscreen";
    if (ctx.locale !== undefined && spec.followsHostLocale(state)) {
      patch.locale = resolveLocale(ctx.locale);
    }
    if (Object.keys(patch).length > 0) updateBase(patch);
  }

  app.addEventListener("hostcontextchanged", applyHostContext);
  app.addEventListener("toolinput", (params) =>
    show({ ...state, loading: true, error: null, ...spec.onToolInput?.(params.arguments ?? {}) }),
  );
  app.addEventListener("toolresult", (params) => void host.applyResult(params));
  app.addEventListener("toolcancelled", () => updateBase({ loading: false }));

  host.update({});
  void app.connect().then(() => {
    const ctx = app.getHostContext();
    if (ctx !== undefined) applyHostContext(ctx);
  });
  return host;
}
