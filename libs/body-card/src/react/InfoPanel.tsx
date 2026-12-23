import type { Body, Locale } from "@solar/types";
import { buildPanelContent } from "#src/card/panelContent";
import { FactRow } from "./FactRow";
import { LocalTimeRow } from "./LocalTimeRow";
import { MoonButtons } from "./MoonButtons";
import "./infoPanel.css";

interface Props {
  body: Body;
  /** Localized name of the parent body (moons and satellites). */
  parentName: string | null;
  /** Localized names of the body's moons, nearest first. */
  moonNames: readonly string[];
  locale: Locale;
  /**
   * Optional: makes each moon name in the "moons" row a button, called with the moon's
   * index in `moonNames` (the MCP widget uses it; the site does not pass it).
   */
  onMoonSelect?: (index: number) => void;
}

/**
 * The info panel (doc 06), shared by the site and the MCP widget. Its texts come from
 * `buildPanelContent` (@solar/body-card); the card look is in `infoPanel.css`. Where the
 * panel sits on screen is up to the host page (`.info-panel` placement and card sizing).
 */
export function InfoPanel({ body, parentName, moonNames, locale, onMoonSelect }: Props) {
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
            <FactRow
              key={fact.key}
              label={fact.label}
              value={
                fact.key === "moons" && onMoonSelect !== undefined ? (
                  <MoonButtons names={moonNames} onSelect={onMoonSelect} />
                ) : (
                  fact.value
                )
              }
            />
          ))}
          {content.showLocalTime && <LocalTimeRow locale={locale} />}
        </div>

        <hr className="info-rule" />
        <p className="info-funfact">{content.funFact}</p>
      </div>
    </div>
  );
}
