import type { Body, BodyDto } from "@solar/types";

/**
 * The body as `/api/bodies` serves it. Fields are copied one by one, never spread: a field
 * added to the model stays internal until it is added here and to the DTO.
 */
export function toBodyDto(body: Body): BodyDto {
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
