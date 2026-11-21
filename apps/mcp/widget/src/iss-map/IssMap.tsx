import { useEffect, useMemo, useState } from "react";
import type { Locale, WhereIsIssResult } from "@solar/contracts";
import { TEXTURES_CREDIT, t } from "@solar/body-card";
import { HostLink } from "../HostLink";
import { MAP_HEIGHT, MAP_WIDTH, issMapState, mapPoint, tleOf, trackSegments } from "./issMapResult";

/** What the ISS map shows; driven by main.tsx from the host's notifications. */
export interface IssMapState {
  /** The latest `where_is_iss` result; null until one arrives. */
  result: WhereIsIssResult | null;
  loading: boolean;
  /** Message of the last failed call, null when the last call succeeded. */
  error: string | null;
  /** Language of the widget's texts: the host locale (`where_is_iss` has no `lang`). */
  locale: Locale;
  fullscreen: boolean;
}

interface Props {
  state: IssMapState;
  /** Opens a URL through the host (a sandboxed view cannot open windows itself). */
  openLink: (url: string) => void;
}

const TICK_MS = 1000;
/** Radii of the ISS dot and of its pulse ring (live only), in map units (degrees). */
const DOT_RADIUS = 2.2;
const PULSE_RADIUS = 3;

/** The current time, every second while `live` and the page is visible; frozen otherwise. */
function useNow(live: boolean, fixedMs: number): number {
  const [now, setNow] = useState(() => (live ? Date.now() : fixedMs));
  useEffect(() => {
    if (!live) {
      setNow(fixedMs);
      return;
    }
    let id: number | undefined;
    const start = () => {
      setNow(Date.now());
      id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    };
    const stop = () => window.clearInterval(id);
    const onVisibility = () => (document.hidden ? stop() : start());
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [live, fixedMs]);
  return now;
}

/** "48,95° N" — two decimals in the locale's notation, localized cardinal letter. */
function coordinate(locale: Locale, value: number, positive: "N" | "E"): string {
  const number = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const letter =
    positive === "N"
      ? t(locale, value >= 0 ? "compassN" : "compassS")
      : t(locale, value >= 0 ? "compassE" : "compassW");
  return `${number.format(Math.abs(value))}° ${letter}`;
}

/**
 * The MCP App view of `where_is_iss`: Earth's map (equirectangular), the ISS and its ground
 * track one orbit back (solid) and ahead (dashed), followed live when no date was asked. The
 * position is propagated here from the result's TLE (@solar/ephemeris), so following the ISS
 * costs no call to the server.
 */
export function IssMap({ state, openLink }: Props) {
  const { result, loading, error, locale, fullscreen } = state;
  const live = result?.live ?? false;
  const fixedMs = result === null ? 0 : Date.parse(result.timestampIso);
  const now = useNow(live, fixedMs);
  const tle = useMemo(() => (result === null ? null : tleOf(result)), [result]);
  const view = useMemo(() => (tle === null ? null : issMapState(tle, now)), [tle, now]);

  if (result === null || view === null) {
    return (
      <main className="iss">
        <div className={error === null ? "iss-status" : "iss-status iss-status-error"}>
          {error === null ? t(locale, "widgetLoading") : `${t(locale, "issMapError")} ${error}`}
        </div>
      </main>
    );
  }

  const { point, track } = view;
  const past = trackSegments(track.filter((p) => p.timeMs <= now));
  const ahead = trackSegments(track.filter((p) => p.timeMs >= now));
  const { x, y } = mapPoint(point.longitudeDeg, point.latitudeDeg);
  const km = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const speed = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <main className={fullscreen ? "iss iss-fullscreen" : "iss"} aria-busy={loading}>
      {error !== null && (
        <div className="iss-status iss-status-error" role="alert">
          {t(locale, "issMapError")} {error}
        </div>
      )}
      <div className="iss-map">
        <svg
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="ISS"
        >
          <image
            href={`${result.assetBaseUrl}/textures/earth-1k.webp`}
            width={MAP_WIDTH}
            height={MAP_HEIGHT}
            preserveAspectRatio="none"
            onLoad={() => (document.body.dataset["view"] = "iss-map")}
          />
          {past.map((pts) => (
            <polyline key={`p${pts}`} className="iss-track" points={pts} />
          ))}
          {ahead.map((pts) => (
            <polyline key={`a${pts}`} className="iss-track iss-track-ahead" points={pts} />
          ))}
          {live && <circle className="iss-pulse" cx={x} cy={y} r={PULSE_RADIUS} />}
          <circle className="iss-dot" cx={x} cy={y} r={DOT_RADIUS} />
        </svg>
        {loading && <div className="iss-badge iss-loading">{t(locale, "widgetLoading")}</div>}
      </div>
      <div className="iss-facts">
        <span className="iss-name">ISS</span>
        <span>
          {coordinate(locale, point.latitudeDeg, "N")} ·{" "}
          {coordinate(locale, point.longitudeDeg, "E")}
        </span>
        <span>
          {km.format(point.altitudeKm)} km · {speed.format(point.speedKmS)} km/s
        </span>
        {live ? (
          <span className="iss-live">{t(locale, "issLive")}</span>
        ) : (
          <span>{when.format(new Date(fixedMs))}</span>
        )}
      </div>
      <footer className="iss-footer">
        <HostLink
          url={`${result.assetBaseUrl}/iss`}
          label={`${t(locale, "openInSite")} ↗`}
          openLink={openLink}
        />
        <HostLink url={TEXTURES_CREDIT.url} label={TEXTURES_CREDIT.label} openLink={openLink} />
      </footer>
    </main>
  );
}
