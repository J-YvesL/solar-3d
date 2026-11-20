import { InfoPanel } from "@solar/body-card/react";
import type { NamedBody, ShowBodyResult, Locale } from "@solar/contracts";
import { t } from "@solar/body-card";
import { BodyCanvas } from "./BodyCanvas";
import { HostLink, TEXTURES_CREDIT_URL } from "./HostLink";

/** What the widget shows; driven by main.tsx from the host's notifications. */
export interface WidgetState {
  /** The latest `show_body` result; null until one arrives. */
  result: ShowBodyResult | null;
  /** A call is in flight (the model's, before its result, or a moon click). */
  loading: boolean;
  /** Message of the last failed call, null when the last call succeeded. */
  error: string | null;
  /** Language for the widget's own texts before a result gives one. */
  locale: Locale;
  /** The host shows the widget fullscreen. */
  fullscreen: boolean;
}

interface Props {
  state: WidgetState;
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
export function Widget({ state, openLink, selectBody }: Props) {
  const { result, loading, error, fullscreen } = state;
  const locale = result?.lang ?? state.locale;

  if (result === null) {
    return (
      <main className="widget">
        <div className={error === null ? "widget-status" : "widget-status widget-status-error"}>
          {error === null ? t(locale, "widgetLoading") : `${t(locale, "widgetError")} ${error}`}
        </div>
      </main>
    );
  }

  // Only moons and the ISS go back up; a planet's parent (the Sun) is not offered.
  const back =
    result.body.type === "moon" || result.body.type === "satellite" ? result.parent : null;

  return (
    <main className={fullscreen ? "widget widget-fullscreen" : "widget"} aria-busy={loading}>
      {error !== null && (
        <div className="widget-status widget-status-error" role="alert">
          {t(locale, "widgetError")} {error}
        </div>
      )}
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
      <footer className="widget-footer">
        <HostLink
          url={`${result.assetBaseUrl}/${result.body.id}`}
          label={`${t(locale, "openInSite")} ↗`}
          openLink={openLink}
        />
        <HostLink
          url={TEXTURES_CREDIT_URL}
          label="Textures: Solar System Scope (CC BY 4.0)"
          openLink={openLink}
        />
      </footer>
    </main>
  );
}
