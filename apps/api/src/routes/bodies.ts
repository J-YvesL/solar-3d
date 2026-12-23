import { Hono } from "hono";
import type { Locale } from "@solar/contracts";
import { localizeBodies } from "@solar/body-card";
import { computeBodyStates } from "@solar/ephemeris";
import { getIssTle, tleSourceFor } from "@solar/worker-kit";
import type { AppEnv, Bindings } from "#src/types/env";
import type { BodiesResponse } from "#src/schemas/bodies";
import { InvalidParamError } from "#src/utils/errors";
import { parseDate, parseLang } from "#src/utils/parsers";

export const bodiesRoute = new Hono<AppEnv>();

bodiesRoute.get("/", async (c) => {
  try {
    const date = parseDate(c.req.query("date"));
    const lang = parseLang(c.req.query("lang"));
    const response = await buildBodiesResponse(date, lang, c.env);

    // Positions move slowly at the site's scale: a reload within 30 s may reuse the response.
    c.header("Cache-Control", "max-age=30");
    return c.json(response);
  } catch (error) {
    if (error instanceof InvalidParamError) return c.json({ error: error.message }, 400);
    throw error; // unexpected: Hono logs it and answers 500
  }
});

async function buildBodiesResponse(
  date: Date,
  lang: Locale,
  env: Bindings,
): Promise<BodiesResponse> {
  const issTle = await getIssTle(tleSourceFor(env));
  return {
    epochIso: date.toISOString(),
    bodies: localizeBodies(computeBodyStates(date, issTle), lang),
  };
}
