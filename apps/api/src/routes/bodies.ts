import { Hono } from "hono";
import type { BodiesResponse } from "@solar/contracts";
import { DEFAULT_LOCALE, isLocale, localizeBodies } from "@solar/body-card";
import { computeBodyStates } from "@solar/ephemeris";
import { getIssTle, tleSourceFor } from "@solar/worker-kit";
import type { AppEnv } from "../env";

export const bodiesRoute = new Hono<AppEnv>();

bodiesRoute.get("/", async (c) => {
  const dateStr = c.req.query("date");

  let date: Date;
  if (dateStr === undefined || dateStr === "") {
    date = new Date();
  } else {
    date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) {
      return c.json({ error: "Invalid date" }, 400);
    }
  }

  // Exact locale codes only (doc 09): an unknown code is a 400, an empty or absent one is English.
  const langStr = c.req.query("lang");
  if (langStr !== undefined && langStr !== "" && !isLocale(langStr)) {
    return c.json({ error: "Invalid lang" }, 400);
  }
  const lang = langStr !== undefined && isLocale(langStr) ? langStr : DEFAULT_LOCALE;

  const bodies = computeBodyStates(date, await getIssTle(tleSourceFor(c.env)));

  const response: BodiesResponse = {
    epochIso: date.toISOString(),
    bodies: localizeBodies(bodies, lang),
  };
  // Positions move slowly at the site's scale: a reload within 30 s may reuse the response.
  c.header("Cache-Control", "max-age=30");
  return c.json(response);
});
