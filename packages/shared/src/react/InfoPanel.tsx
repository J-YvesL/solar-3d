import { useEffect, useState } from "react";
import type { BodyDto } from "../bodies";
import type { Locale } from "../text/locale";
import { t } from "../text/strings";
import { buildPanelContent } from "../text/panelContent";
import "./infoPanel.css";

interface Props {
  body: BodyDto;
  /** Localized name of the parent body (moons and satellites). */
  parentName: string | null;
  /** Localized names of the body's moons, nearest first. */
  moonNames: readonly string[];
  locale: Locale;
}

/** Live clock row in the visitor's own time zone — shown for Earth only. */
function LocalTimeRow({ locale }: { locale: Locale }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const time = now.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return <FactRow label={t(locale, "localTime")} value={`${time} (${zone})`} />;
}

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="fact-row">
      <span className="fact-label">{label}</span>
      <span className="fact-value">{value}</span>
    </div>
  );
}

/**
 * The info panel (doc 06), shared by the site and the MCP widget. Its texts come from
 * `buildPanelContent` (@solar/shared/text); the card look is in `infoPanel.css`. Where the
 * panel sits on screen is up to the host page (`.info-panel` placement and card sizing).
 */
export function InfoPanel({ body, parentName, moonNames, locale }: Props) {
  const content = buildPanelContent(body, { parentName, moonNames }, locale);

  return (
    <div className="info-panel">
      <div className="info-card">
        <header className="info-header">
          <h1 className="info-name">{content.name}</h1>
          <span className="info-badge" style={{ color: content.color }}>
            {content.typeLabel}
          </span>
        </header>

        <p className="info-description">{content.description}</p>

        <div className="fact-list">
          {content.facts.map((fact) => (
            <FactRow key={fact.key} label={fact.label} value={fact.value} />
          ))}
          {content.showLocalTime && <LocalTimeRow locale={locale} />}
        </div>

        <hr className="info-rule" />
        <p className="info-funfact">{content.funFact}</p>
      </div>
    </div>
  );
}
