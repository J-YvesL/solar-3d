import type { BodyType } from "../bodies";
import type { Locale } from "./locale";
import { t } from "./strings";

const NARROW_NBSP = "\u202F"; // narrow no-break space

/** Integer with narrow no-break space grouping, e.g. 6371 → "6 371". */
export function formatInteger(n: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(n)).replace(/,/g, NARROW_NBSP);
}

/**
 * One decimal with the locale's decimal separator: "." in English, "," in fr/es/it/de
 * (doc 09), e.g. 29.46 → "29.5" (en) / "29,5" (fr).
 */
export function formatDecimal1(n: number, locale: Locale): string {
  const fixed = (Math.round(n * 10) / 10).toFixed(1);
  return locale === "en" ? fixed : fixed.replace(".", ",");
}

/** Radius: < 1 km → whole meters (e.g. the ISS, "55 m"), else whole km (doc 06). */
export function formatRadius(km: number, locale: Locale): string {
  if (km < 1) return `${formatInteger(km * 1000)} ${t(locale, "meters")}`;
  return `${formatInteger(km)} km`;
}

/** Orbital period: < 2 h → minutes, < 2 days → hours, < 730 days → days, else years (doc 06). */
export function humanizeOrbitalPeriod(days: number, locale: Locale): string {
  if (days * 24 < 2) return `${Math.round(days * 1440)} ${t(locale, "minutes")}`;
  if (days < 2) return `${Math.round(days * 24)} ${t(locale, "hours")}`;
  if (days < 730) return `${Math.round(days)} ${t(locale, "days")}`;
  return `${formatDecimal1(days / 365.25, locale)} ${t(locale, "years")}`;
}

/** Rotation period: < 2 h → minutes, < 48 h → hours, else days (1 decimal) (doc 06). */
export function humanizeRotation(hours: number, locale: Locale): string {
  if (hours < 2) return `${Math.round(hours * 60)} ${t(locale, "minutes")}`;
  if (hours < 48) return `${Math.round(hours)} ${t(locale, "hours")}`;
  return `${formatDecimal1(hours / 24, locale)} ${t(locale, "days")}`;
}

/** Localized body type, as shown in the info-panel badge. */
export function typeLabel(type: BodyType, locale: Locale): string {
  if (type === "star") return t(locale, "typeStar");
  if (type === "planet") return t(locale, "typePlanet");
  if (type === "dwarfPlanet") return t(locale, "typeDwarfPlanet");
  if (type === "satellite") return t(locale, "typeSatellite");
  return t(locale, "typeMoon");
}
