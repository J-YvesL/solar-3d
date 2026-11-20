import type { BodyDto } from "./bodies";
import type { Locale } from "./text/locale";
import type { PanelContent } from "./text/panelContent";

/** A body named in a show_body result (parent or moon), name in the result's language. */
export interface NamedBody {
  id: string;
  name: string;
}

/**
 * The `structuredContent` of the MCP tool `show_body`: produced by the backend tool,
 * rendered by the widget. Texts are in `lang`.
 */
export interface ShowBodyResult {
  /** Instant of the orbital state (UTC, ISO 8601). */
  epochIso: string;
  lang: Locale;
  /** The body as served by /api/bodies. */
  body: BodyDto;
  parent: NamedBody | null;
  /** Moons of the body (type moon only), nearest first. */
  moons: NamedBody[];
  /** The info-card content, identical to the site's panel (also the tool's text fallback). */
  panel: PanelContent;
}
