// @solar/shared/text — pure TypeScript (no three, no react): UI strings, fact formatting
// and info-panel content, shared by the site, the MCP widget and the MCP server.
export type { Locale } from "./locale";
export { SUPPORTED_LOCALES, DEFAULT_LOCALE, isLocale, resolveLocale } from "./locale";
export type { UiKey } from "./strings";
export { t } from "./strings";
export { isPlanetLike } from "./bodyKind";
export {
  formatInteger,
  formatDecimal1,
  formatRadius,
  humanizeOrbitalPeriod,
  humanizeRotation,
  typeLabel,
} from "./format";
export type { Fact, FactKey, PanelContent, PanelContext } from "./panelContent";
export { buildPanelContent, panelContextFor } from "./panelContent";
