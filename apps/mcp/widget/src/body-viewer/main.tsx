import type { NamedBody } from "@solar/contracts";
import { DEFAULT_LOCALE, isLocale } from "@solar/body-card";
import { firstText, startWidget, type WidgetHost } from "../shared/startWidget";
import { BodyViewer, type BodyViewerState } from "./BodyViewer";
import { parseShowBodyResult } from "./showBodyResult";
import "../shared/widget.css";
import "./bodyViewer.css";

const TOOL = "show_body";

/** The date argument of the model's call, reused when a moon is clicked (same instant). */
let callDate: string | undefined;

/**
 * A moon name or the back-to-parent button was clicked: call show_body through the host,
 * show that body here, then tell the model what the user now sees (sent with the next user
 * message).
 */
function selectBody(host: WidgetHost<BodyViewerState>, target: NamedBody): void {
  const { result, loading } = host.state();
  if (result === null || loading) return;
  host.update({ loading: true, error: null });
  const args = { bodyId: target.id, lang: result.lang, ...(callDate ? { date: callDate } : {}) };
  host.app
    .callServerTool({ name: TOOL, arguments: args })
    .then((called) => {
      if (!host.applyResult(called)) return;
      void host.app.updateModelContext({
        content: [
          {
            type: "text",
            text: `The user opened ${target.name} from the ${TOOL} widget, which now shows it:\n${firstText(called)}`,
          },
        ],
      });
    })
    .catch((err: unknown) => host.update({ loading: false, error: String(err) }));
}

startWidget<BodyViewerState>({
  name: "solar-3d body viewer",
  initial: { result: null, loading: true, error: null, locale: DEFAULT_LOCALE, fullscreen: false },
  parseResult(structuredContent) {
    const result = parseShowBodyResult(structuredContent);
    return result === null ? null : { result };
  },
  render: (state, host) => (
    <BodyViewer
      state={state}
      openLink={host.openLink}
      selectBody={(target) => selectBody(host, target)}
    />
  ),
  lang: (state) => state.result?.lang ?? state.locale,
  // Once a result is shown, its language wins over the host's.
  followsHostLocale: (state) => state.result === null,
  onToolInput(args) {
    callDate = typeof args["date"] === "string" ? args["date"] : undefined;
    const lang = args["lang"];
    return typeof lang === "string" && isLocale(lang) ? { locale: lang } : {};
  },
});
