import type { RouteHandler } from "@hono/zod-openapi";
import type { BodiesResponse, Locale } from "@solar/types";
import { localizeBodies } from "@solar/body-card";
import { computeBodyStates } from "@solar/ephemeris";
import { getIssTle, tleSourceFor } from "@solar/worker-kit";
import type { AppEnv, Bindings } from "#src/types/env";
import { toBodyDto } from "./bodies.mappers";
import type { getBodies } from "./bodies.routes";

export const getBodiesHandler: RouteHandler<typeof getBodies, AppEnv> = async (c) => {
  const { date, lang } = c.req.valid("query");
  const response = await buildBodiesResponse(date, lang, c.env);

  // Positions move slowly at the site's scale: a reload within 30 s may reuse the response.
  c.header("Cache-Control", "max-age=30");
  return c.json(response, 200);
};

async function buildBodiesResponse(
  date: Date,
  lang: Locale,
  env: Bindings,
): Promise<BodiesResponse> {
  const issTle = await getIssTle(tleSourceFor(env));
  const bodies = localizeBodies(computeBodyStates(date, issTle), lang);
  return {
    epochIso: date.toISOString(),
    bodies: bodies.map(toBodyDto),
  };
}
