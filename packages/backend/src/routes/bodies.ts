import { Hono } from "hono";
import type { BodiesResponse } from "@solar/shared";
import { DEFAULT_LOCALE, isLocale } from "@solar/shared/text";
import { computeBodyStates } from "../ephemeris/state";
import { localizeBodies } from "../data/localize";
import { isTleOffline, type AppEnv } from "../env";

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

  const bodies = await computeBodyStates(date, {
    offline: isTleOffline(c.env),
    store: c.env?.TLE_CACHE,
  });

  const response: BodiesResponse = {
    epochIso: date.toISOString(),
    bodies: localizeBodies(bodies, lang),
  };
  return c.json(response);
});
