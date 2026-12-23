import type { BodyDto, ShowBodyResult, SunOrbit, Locale } from "@solar/types";
import { buildPanelContent, moonsOf, orbitsPlanet, panelContextFor } from "@solar/body-card";

/**
 * The tool result for one body among all localized bodies — pure, for tests. Typed with
 * the shared `ShowBodyResult` that the widget renders; the handler checks it also
 * satisfies the output schema.
 */
export function showBody(
  bodies: readonly BodyDto[],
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
    body: { ...body },
    parent: parent ? { id: parent.id, name: parent.name } : null,
    moons: context.moonNames.length > 0 ? moons.map((m) => ({ id: m.id, name: m.name })) : [],
    panel: buildPanelContent(body, context, lang),
    sunOrbit: sunOrbitOf(body, bodies),
    assetBaseUrl,
  };
}

/** The body's own orbit around the Sun, or its parent planet's for a moon or satellite. */
function sunOrbitOf(body: BodyDto, bodies: readonly BodyDto[]): SunOrbit | null {
  const around = orbitsPlanet(body.type) ? bodies.find((b) => b.id === body.parentId) : body;
  if (around === undefined || around.orbitalAngleDeg === null) return null;
  return { orbitalAngleDeg: around.orbitalAngleDeg, inclinationDeg: around.inclinationDeg ?? 0 };
}
