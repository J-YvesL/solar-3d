import { z } from "zod";

export const bodyInfoSchema = z
  .object({
    description: z.string(),
    composition: z.string(),
    funFact: z.string(),
  })
  .meta({ id: "BodyInfo", description: "Texts of the info card, in the requested language" });

// `meta` and `describe` feed the OpenAPI document of apps/api; more on the fields in doc 02.
export const bodyDtoSchema = z
  .object({
    id: z.string().describe("Lowercase English id, e.g. earth"),
    name: z.string().describe("Display name, in the requested language"),
    type: z.enum(["star", "planet", "dwarfPlanet", "moon", "satellite"]),
    parentId: z.string().nullable().describe("Id of the body it orbits; null for the Sun"),
    // physical
    radiusKm: z.number(),
    rotationPeriodHours: z.number().describe("Always > 0"),
    axialTiltDeg: z.number().describe("0 to 180; above 90 the spin looks retrograde"),
    poleEclipticLonDeg: z
      .number()
      .describe("Ecliptic longitude the spin pole leans toward; 0 for moons"),
    color: z.string().describe("#RRGGBB"),
    // orbit (null for the sun)
    semiMajorAxisKm: z.number().nullable().describe("Null for the Sun"),
    eccentricity: z.number().nullable().describe("0 for moons; null for the Sun"),
    inclinationDeg: z
      .number()
      .nullable()
      .describe("To the ecliptic (planets) or the parent's orbit plane (moons); null for the Sun"),
    nodeLonDeg: z
      .number()
      .nullable()
      .describe("Longitude of the ascending node, satellites only; null for the others"),
    orbitalPeriodDays: z.number().nullable().describe("Null for the Sun"),
    // state at epochIso
    orbitalAngleDeg: z
      .number()
      .nullable()
      .describe("Position on the orbit at epochIso, 0 to 360; null for the Sun"),
    rotationAngleDeg: z.number().describe("Spin phase at epochIso, 0 to 360"),
    // panel content
    info: bodyInfoSchema,
  })
  .meta({ id: "Body" });

export const bodiesResponseSchema = z
  .object({
    epochIso: z.iso.datetime().describe("Instant of the positions (UTC)"),
    bodies: z.array(bodyDtoSchema),
  })
  .meta({ id: "BodiesResponse" });

/** A body as `/api/bodies` serves it. */
export type BodyDto = z.infer<typeof bodyDtoSchema>;

/** The response of `GET /api/bodies`. */
export type BodiesResponse = z.infer<typeof bodiesResponseSchema>;
