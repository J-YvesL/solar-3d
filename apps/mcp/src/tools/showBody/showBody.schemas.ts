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

const fact = z.object({ key: z.string(), label: z.string(), value: z.string() });
const sunOrbit = z.object({ orbitalAngleDeg: z.number(), inclinationDeg: z.number() });
const namedBody = z.object({ id: z.string(), name: z.string() });

export const showBodyOutput = z.object({
  epochIso: z.string().describe("Instant of the orbital state (UTC)."),
  lang: z.enum(SUPPORTED_LOCALES),
  body: z
    .looseObject({
      id: z.string(),
      name: z.string(),
      type: z.string(),
      parentId: z.string().nullable(),
    })
    .describe("The body as served by /api/bodies (BodyDto), texts in `lang`."),
  parent: namedBody.nullable(),
  moons: z.array(namedBody).describe("Moons of the body, nearest first (type moon only)."),
  panel: z
    .object({
      name: z.string(),
      typeLabel: z.string(),
      color: z.string(),
      description: z.string(),
      facts: z.array(fact),
      funFact: z.string(),
      showLocalTime: z.boolean(),
    })
    .describe("The info-card content, identical to the solar-3d site's panel."),
  sunOrbit: sunOrbit
    .nullable()
    .describe(
      "Orbit around the Sun of the body, or of its parent planet for a moon or the ISS " +
        "(null for the Sun): the widget's lighting direction.",
    ),
  assetBaseUrl: z.string().describe("Origin of the textures and 3D model the widget loads."),
});
