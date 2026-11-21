import { InfoPanel } from "@solar/body-card/react";
import type { NamedBody, ShowBodyResult } from "@solar/contracts";
import { orbitsPlanet, t } from "@solar/body-card";
import type { BaseWidgetState } from "../shared/startWidget";
import { StatusLine, WidgetFooter } from "../shared/WidgetChrome";
import { BodyCanvas } from "./BodyCanvas";

/** What the body viewer shows; driven by main.tsx from the host's notifications. */
export interface BodyViewerState extends BaseWidgetState {
  /** The latest `show_body` result; null until one arrives. */
  result: ShowBodyResult | null;
}

interface Props {
  state: BodyViewerState;
  /** Opens a URL through the host (a sandboxed view cannot open windows itself). */
  openLink: (url: string) => void;
  /** Shows another body (a moon of the current one, or its parent) in this same widget. */
  selectBody: (target: NamedBody) => void;
}

/**
 * The MCP App view of `show_body`: the body in 3D next to the site's info panel (stacked
 * when narrow), a link to the body's page on the site and the texture credit. A moon name
 * in the panel shows that moon here, without going through the model; on a moon (or the
 * ISS) a back button over the view shows its parent.
 */
export function BodyViewer({ state, openLink, selectBody }: Props) {
  const { result, loading, error, fullscreen } = state;
  const locale = result?.lang ?? state.locale;

  if (result === null) {
    return (
      <main className="widget">
        <StatusLine
          error={error !== null}
          message={
            error === null ? t(locale, "widgetLoading") : `${t(locale, "widgetError")} ${error}`
          }
        />
      </main>
    );
  }

  // Only moons and the ISS go back up; a planet's parent (the Sun) is not offered.
  const back = orbitsPlanet(result.body.type) ? result.parent : null;

  return (
    <main className={fullscreen ? "widget widget-fullscreen" : "widget"} aria-busy={loading}>
      {error !== null && <StatusLine error message={`${t(locale, "widgetError")} ${error}`} />}
      <div className="widget-body">
        <div className="widget-view-box">
          <BodyCanvas result={result} inline={!fullscreen} />
          {back !== null && (
            <button
              type="button"
              className="widget-back"
              disabled={loading}
              onClick={() => selectBody(back)}
            >
              <svg className="widget-back-icon" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M10 3 5 8l5 5" />
              </svg>
              {back.name}
            </button>
          )}
          {loading && <div className="widget-loading">{t(locale, "widgetLoading")}</div>}
        </div>
        <InfoPanel
          key={result.body.id}
          body={result.body}
          parentName={result.parent?.name ?? null}
          moonNames={result.moons.map((m) => m.name)}
          locale={result.lang}
          onMoonSelect={
            loading
              ? undefined
              : (index) => {
                  const moon = result.moons[index];
                  if (moon !== undefined) selectBody(moon);
                }
          }
        />
      </div>
      <WidgetFooter
        siteUrl={`${result.assetBaseUrl}/${result.body.id}`}
        locale={locale}
        openLink={openLink}
      />
    </main>
  );
}
