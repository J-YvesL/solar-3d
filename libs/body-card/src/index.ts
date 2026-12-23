// @solar/body-card — everything a body's card says, pure TypeScript (no three, no react):
// languages, UI strings, fact formatting, the card content, and the bodies' own texts with
// their translations. The React card itself is the separate entry @solar/body-card/react.
export { SUPPORTED_LOCALES, DEFAULT_LOCALE, isLocale, resolveLocale } from "#src/i18n/locale";
export { t } from "#src/i18n/strings";
export { TEXTURES_CREDIT } from "./credits";
export {
  childrenOf,
  isPlanetLike,
  moonsOf,
  orbitsPlanet,
  planetSystemId,
} from "#src/bodies/bodyKind";
export { bodyInfo } from "#src/texts/bodyInfo";
export { localizeBodies, localizedTexts } from "#src/texts/localize";
export { buildPanelContent, panelContextFor } from "#src/card/panelContent";
