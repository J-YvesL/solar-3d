import type { Body, BodyDto, ShowBodyResult, SunOrbit, Locale } from "@solar/types";
import { buildPanelContent, moonsOf, orbitsPlanet, panelContextFor } from "@solar/body-card";

/**
 * The tool result for one body among all localized bodies — pure, for tests. Typed with
 * the shared `ShowBodyResult` that the widget renders; the handler checks it also
 * satisfies the output schema.
 */
export function showBody(
  bodies: readonly Body[],
  bodyId: string,
  lang: Locale,
  date: Date,
  assetBaseUrl: string,
): ShowBodyResult {
  const body = bodies.find((b) => b.id === bodyId);
  if (body === undefined) throw new Error(`Unknown body: ${bodyId}`);
  const context = panelContextFor(body, bodies);
  const parent = bodies.find((b) => b.id === body.parentId);
  const moons = moonsOf(body.id, bodies);
  return {
    epochIso: date.toISOString(),
    lang,
    body: toBodyDto(body),
    parent: parent ? { id: parent.id, name: parent.name } : null,
    moons: context.moonNames.length > 0 ? moons.map((m) => ({ id: m.id, name: m.name })) : [],
    panel: buildPanelContent(body, context, lang),
    sunOrbit: sunOrbitOf(body, bodies),
    assetBaseUrl,
  };
}

/** The body's own orbit around the Sun, or its parent planet's for a moon or satellite. */
function sunOrbitOf(body: Body, bodies: readonly Body[]): SunOrbit | null {
  const around = orbitsPlanet(body.type) ? bodies.find((b) => b.id === body.parentId) : body;
  if (around === undefined || around.orbitalAngleDeg === null) return null;
  return { orbitalAngleDeg: around.orbitalAngleDeg, inclinationDeg: around.inclinationDeg ?? 0 };
}

/**
 * The body as `/api/bodies` serves it, what the result carries. Fields are copied one by
 * one, never spread: a field added to the model stays internal until it is added here and
 * to the DTO.
 */
function toBodyDto(body: Body): BodyDto {
  return {
    id: body.id,
    name: body.name,
    type: body.type,
    parentId: body.parentId,
    radiusKm: body.radiusKm,
    rotationPeriodHours: body.rotationPeriodHours,
    axialTiltDeg: body.axialTiltDeg,
    poleEclipticLonDeg: body.poleEclipticLonDeg,
    color: body.color,
    semiMajorAxisKm: body.semiMajorAxisKm,
    eccentricity: body.eccentricity,
    inclinationDeg: body.inclinationDeg,
    nodeLonDeg: body.nodeLonDeg,
    orbitalPeriodDays: body.orbitalPeriodDays,
    orbitalAngleDeg: body.orbitalAngleDeg,
    rotationAngleDeg: body.rotationAngleDeg,
    info: {
      description: body.info.description,
      composition: body.info.composition,
      funFact: body.info.funFact,
    },
  };
}
