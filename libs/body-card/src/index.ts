// @solar/body-card — everything a body's card says, pure TypeScript (no three, no react):
// languages, UI strings, fact formatting, the card content, and the bodies' own texts with
// their translations. The React card itself is the separate entry @solar/body-card/react.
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
export type { PanelContext } from "./panelContent";
export { bodyInfo } from "./texts/bodyInfo";
export { localizeBodies, localizedTexts } from "./texts/localize";
export { buildPanelContent, panelContextFor } from "./panelContent";
