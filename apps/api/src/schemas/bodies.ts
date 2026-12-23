import { z } from "zod";
import type { BodyDto as BodyModel } from "@solar/contracts";

export const bodyInfoSchema = z.object({
  description: z.string(),
  composition: z.string(),
  funFact: z.string(),
});

/** A body as `/api/bodies` serves it: fields and units in doc 02. */
export const bodyDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(["star", "planet", "dwarfPlanet", "moon", "satellite"]),
  parentId: z.string().nullable(),
  // physical
  radiusKm: z.number(),
  rotationPeriodHours: z.number(),
  axialTiltDeg: z.number(),
  poleEclipticLonDeg: z.number(),
  color: z.string(),
  // orbit (null for the sun)
  semiMajorAxisKm: z.number().nullable(),
  eccentricity: z.number().nullable(),
  inclinationDeg: z.number().nullable(),
  nodeLonDeg: z.number().nullable(),
  orbitalPeriodDays: z.number().nullable(),
  // state at epochIso
  orbitalAngleDeg: z.number().nullable(),
  rotationAngleDeg: z.number(),
  // panel content
  info: bodyInfoSchema,
  // The site still reads the response as the shared model: the DTO must keep all its fields.
}) satisfies z.ZodType<BodyModel>;

export const bodiesResponseSchema = z.object({
  epochIso: z.iso.datetime(),
  bodies: z.array(bodyDtoSchema),
});

export type BodyDto = z.infer<typeof bodyDtoSchema>;
export type BodiesResponse = z.infer<typeof bodiesResponseSchema>;
