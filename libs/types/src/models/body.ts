export type BodyType = "star" | "planet" | "dwarfPlanet" | "moon" | "satellite";

export interface BodyInfo {
  description: string;
  composition: string;
  funFact: string;
}

/** A body at an instant, as the libs compute and render it (fields and units: doc 02). */
export interface Body {
  id: string;
  name: string;
  type: BodyType;
  parentId: string | null;
  // physical
  radiusKm: number;
  rotationPeriodHours: number;
  axialTiltDeg: number;
  poleEclipticLonDeg: number;
  color: string;
  // orbit (null for the sun)
  semiMajorAxisKm: number | null;
  eccentricity: number | null;
  inclinationDeg: number | null;
  nodeLonDeg: number | null; // ascending-node longitude for satellites (from TLE); null for all other bodies
  orbitalPeriodDays: number | null;
  // state at epochIso
  orbitalAngleDeg: number | null;
  rotationAngleDeg: number;
  // panel content
  info: BodyInfo;
}
