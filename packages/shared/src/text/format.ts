import type { BodyType } from "../bodies";
import type { Locale } from "./locale";
import { t } from "./strings";

const NARROW_NBSP = "\u202F"; // narrow no-break space

/** Integer with narrow no-break space grouping, e.g. 6371 → "6 371". */
export function formatInteger(n: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(n)).replace(/,/g, NARROW_NBSP);
}

function round1(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1);
}

/** Orbital period: < 2 days → hours, < 730 days → days, else years (doc 06). */
export function humanizeOrbitalPeriod(days: number, locale: Locale): string {
  if (days < 2) return `${Math.round(days * 24)} ${t(locale, "hours")}`;
  if (days < 730) return `${Math.round(days)} ${t(locale, "days")}`;
  return `${round1(days / 365.25)} ${t(locale, "years")}`;
}

/** Rotation period: < 48 h → hours, else days (1 decimal) (doc 06). */
export function humanizeRotation(hours: number, locale: Locale): string {
  if (hours < 48) return `${Math.round(hours)} ${t(locale, "hours")}`;
  return `${round1(hours / 24)} ${t(locale, "days")}`;
}

/** Localized body type, as shown in the info-panel badge. */
export function typeLabel(type: BodyType, locale: Locale): string {
  if (type === "star") return t(locale, "typeStar");
  if (type === "planet") return t(locale, "typePlanet");
  if (type === "dwarfPlanet") return t(locale, "typeDwarfPlanet");
  if (type === "satellite") return t(locale, "typeSatellite");
  return t(locale, "typeMoon");
}
