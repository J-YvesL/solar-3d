import { DEFAULT_LOCALE } from "@solar/body-card";
import { startWidget } from "../shared/startWidget";
import { IssMap, type IssMapState } from "./IssMap";
import { issMapState, parseWhereIsIssResult, tleOf } from "./issMapResult";
import "../shared/widget.css";
import "./issMap.css";

/** How often the model is told where the ISS is while the map follows it live. */
const CONTEXT_EVERY_MS = 60_000;

const host = startWidget<IssMapState>({
  name: "solar-3d ISS map",
  initial: { result: null, loading: true, error: null, locale: DEFAULT_LOCALE, fullscreen: false },
  parseResult(structuredContent) {
    const result = parseWhereIsIssResult(structuredContent);
    return result === null ? null : { result };
  },
  render: (state, widget) => <IssMap state={state} openLink={widget.openLink} />,
  lang: (state) => state.locale,
  followsHostLocale: () => true,
});

// While the map follows the ISS live, tell the model where it is now once a minute. The
// host keeps only the latest context and sends it with the next user message, so this
// never adds anything to the conversation by itself.
window.setInterval(() => {
  const { result } = host.state();
  if (result === null || !result.live || document.hidden) return;
  const { point } = issMapState(tleOf(result), Date.now());
  void host.app.updateModelContext({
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
