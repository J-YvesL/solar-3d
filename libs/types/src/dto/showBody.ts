import type { BodyDto } from "./bodies";
import type { Locale } from "../models/locale";
import type { PanelContent } from "../models/panel";

/** A body named in a show_body result (parent or moon), name in the result's language. */
export interface NamedBody {
  id: string;
  name: string;
}

/** Where a body sits on its orbit around the Sun, the angles of `BodyDto`. */
export interface SunOrbit {
  orbitalAngleDeg: number;
  inclinationDeg: number;
}

/**
 * The `structuredContent` of the MCP tool `show_body`: produced by the MCP tool (apps/mcp),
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
  /**
   * Orbit around the Sun of the body, or of its parent planet for a moon or the ISS; null
   * for the Sun. The widget lights the body from the Sun's direction, as the site does.
   */
  sunOrbit: SunOrbit | null;
  /** Origin serving /textures and /models (the MCP server's origin); the widget loads from it. */
  assetBaseUrl: string;
}
