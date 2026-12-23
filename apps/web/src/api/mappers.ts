import type { Body, BodyDto } from "@solar/types";

/** The model of a body received from the API: past this point the site no longer sees DTOs. */
export function toBody(dto: BodyDto): Body {
  return {
    id: dto.id,
    name: dto.name,
    type: dto.type,
    parentId: dto.parentId,
    radiusKm: dto.radiusKm,
    rotationPeriodHours: dto.rotationPeriodHours,
    axialTiltDeg: dto.axialTiltDeg,
    poleEclipticLonDeg: dto.poleEclipticLonDeg,
    color: dto.color,
    semiMajorAxisKm: dto.semiMajorAxisKm,
    eccentricity: dto.eccentricity,
    inclinationDeg: dto.inclinationDeg,
    nodeLonDeg: dto.nodeLonDeg,
    orbitalPeriodDays: dto.orbitalPeriodDays,
    orbitalAngleDeg: dto.orbitalAngleDeg,
    rotationAngleDeg: dto.rotationAngleDeg,
    info: {
      description: dto.info.description,
      composition: dto.info.composition,
      funFact: dto.info.funFact,
    },
  };
}
