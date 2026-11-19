import type { BodyDto } from "../bodies";
import type { Locale } from "./locale";
import { t } from "./strings";
import { isPlanetLike } from "./bodyKind";
import {
  formatInteger,
  formatRadius,
  humanizeOrbitalPeriod,
  humanizeRotation,
  typeLabel,
} from "./format";

export type FactKey =
  | "composition"
  | "radius"
  | "orbitalPeriod"
  | "dayLength"
  | "distance"
  | "moons";

export interface Fact {
  key: FactKey;
  label: string;
  value: string;
}

/** Everything the info panel shows about a body, already localized and formatted. */
export interface PanelContent {
  name: string;
  typeLabel: string;
  /** Badge color (the body's display color). */
  color: string;
  description: string;
  facts: Fact[];
  funFact: string;
  /** Earth only: the site appends a live "your local time" row after the facts. */
  showLocalTime: boolean;
}

export interface PanelContext {
  /** Localized name of the parent body (moons and satellites), used in the distance label. */
  parentName: string | null;
  /** Localized names of the body's moons (type "moon" only), nearest first. Empty if none. */
  moonNames: readonly string[];
}

/**
 * The panel context of a body among all bodies: localized parent name, and for planets and
 * dwarf planets the names of their moons (type "moon" only — the ISS is not listed), nearest first.
 */
export function panelContextFor(body: BodyDto, bodies: readonly BodyDto[]): PanelContext {
  const parentName =
    body.parentId !== null ? (bodies.find((b) => b.id === body.parentId)?.name ?? null) : null;
  const moonNames = isPlanetLike(body.type)
    ? bodies
        .filter((b) => b.parentId === body.id && b.type === "moon")
        .sort((a, b) => (a.semiMajorAxisKm ?? 0) - (b.semiMajorAxisKm ?? 0))
        .map((b) => b.name)
    : [];
  return { parentName, moonNames };
}

/**
 * Builds the info-panel content for a body (doc 06): the single source of the texts
 * shown by the site, the MCP widget and the `show_body` text fallback.
 * Facts in display order; rows that do not apply to the body are omitted.
 */
export function buildPanelContent(
  body: BodyDto,
  { parentName, moonNames }: PanelContext,
  locale: Locale,
): PanelContent {
  const facts: Fact[] = [
    { key: "composition", label: t(locale, "composition"), value: body.info.composition },
    { key: "radius", label: t(locale, "radius"), value: formatRadius(body.radiusKm, locale) },
  ];
  if (body.orbitalPeriodDays !== null) {
    facts.push({
      key: "orbitalPeriod",
      label: t(locale, "orbitalPeriod"),
      value: humanizeOrbitalPeriod(body.orbitalPeriodDays, locale),
    });
  }
  facts.push({
    key: "dayLength",
    label: t(locale, "dayLength"),
    value: humanizeRotation(body.rotationPeriodHours, locale),
  });
  if (body.semiMajorAxisKm !== null) {
    const orbitsParent =
      (body.type === "moon" || body.type === "satellite") && body.parentId !== null;
    facts.push({
      key: "distance",
      label: orbitsParent
        ? t(locale, "distanceFromParent", { parent: parentName ?? body.parentId ?? "" })
        : t(locale, "distanceFromSun"),
      value: `${formatInteger(body.semiMajorAxisKm)} km`,
    });
  }
  if (moonNames.length > 0) {
    facts.push({ key: "moons", label: t(locale, "moons"), value: moonNames.join(", ") });
  }

  return {
    name: body.name,
    typeLabel: typeLabel(body.type, locale),
    color: body.color,
    description: body.info.description,
    facts,
    funFact: body.info.funFact,
    showLocalTime: body.id === "earth",
  };
}
