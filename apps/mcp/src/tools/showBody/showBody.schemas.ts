import { z } from "zod";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@solar/body-card";
import { BODIES } from "@solar/ephemeris";

/** Body ids straight from the data table, so the enum follows the bodies the API serves. */
const BODY_IDS = BODIES.map((b) => b.id) as [string, ...string[]];

export const showBodyInput = z.object({
  bodyId: z
    .enum(BODY_IDS)
    .describe(
      "Body id, lowercase English: sun, the planets (mercury … neptune), pluto, their moons " +
        "(e.g. moon, titan, europa, charon) or iss. Map the user's wording to this id " +
        "(« Saturne » → saturn, « la Lune » → moon).",
    ),
  lang: z
    .enum(SUPPORTED_LOCALES)
    .default(DEFAULT_LOCALE)
    .describe("Language of the texts: the language of the conversation if supported, else en."),
  date: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("ISO 8601 instant for the orbital state (e.g. 2026-11-19T21:00:00Z). Omit for now."),
});
