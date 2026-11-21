import { describe, expect, it } from "vitest";
import type { BodyDto } from "@solar/contracts";
import { buildPanelContent, panelContextFor } from "./panelContent";
import {
  formatInteger,
  formatRadius,
  humanizeOrbitalPeriod,
  humanizeRotation,
  typeLabel,
} from "./format";

const NNBSP = "\u202F";

function body(overrides: Partial<BodyDto>): BodyDto {
  return {
    id: "x",
    name: "X",
    type: "planet",
    parentId: "sun",
    radiusKm: 1000,
    rotationPeriodHours: 10,
    axialTiltDeg: 0,
    poleEclipticLonDeg: 0,
    color: "#ffffff",
    semiMajorAxisKm: 1000,
    eccentricity: 0,
    inclinationDeg: 0,
    nodeLonDeg: null,
    orbitalPeriodDays: 100,
    orbitalAngleDeg: 0,
    rotationAngleDeg: 0,
    info: { description: "desc", composition: "comp", funFact: "fun" },
    ...overrides,
  };
}

describe("formatters", () => {
  it("groups integers with a narrow no-break space", () => {
    expect(formatInteger(1_433_530_000)).toBe(`1${NNBSP}433${NNBSP}530${NNBSP}000`);
    expect(formatInteger(6371)).toBe(`6${NNBSP}371`);
    expect(formatInteger(2574.7)).toBe(`2${NNBSP}575`);
    expect(formatInteger(6371).charCodeAt(1)).toBe(0x202f); // U+202F, not a plain space
  });

  it("formats radii: whole meters below 1 km, else whole km", () => {
    expect(formatRadius(0.055, "en")).toBe("55 m"); // ISS
    expect(formatRadius(0.9994, "fr")).toBe(`999 m`);
    expect(formatRadius(1, "de")).toBe("1 km");
    expect(formatRadius(6.2, "it")).toBe("6 km"); // Deimos, unchanged
    expect(formatRadius(6371, "es")).toBe(`6${NNBSP}371 km`);
  });

  it("humanizes orbital periods: minutes < 2 h, hours < 2 d, days < 730 d, else years", () => {
    expect(humanizeOrbitalPeriod(0.0645503, "en")).toBe("93 min"); // ISS, from its TLE
    expect(humanizeOrbitalPeriod(1.99 / 24, "fr")).toBe("119 min");
    expect(humanizeOrbitalPeriod(2 / 24, "fr")).toBe("2 heures");
    expect(humanizeOrbitalPeriod(0.3189, "es")).toBe("8 horas"); // Phobos, unchanged
    expect(humanizeOrbitalPeriod(15.9454, "de")).toBe("16 Tage");
    expect(humanizeOrbitalPeriod(10759.22, "fr")).toBe("29,5 ans");
  });

  it("humanizes rotation: minutes < 2 h, hours < 48 h, else days with 1 decimal", () => {
    expect(humanizeRotation(1.5492, "de")).toBe("93 min"); // ISS
    expect(humanizeRotation(1.99, "it")).toBe("119 min");
    expect(humanizeRotation(2, "it")).toBe("2 ore");
    expect(humanizeRotation(10.656, "fr")).toBe("11 heures");
    expect(humanizeRotation(382.6896, "de")).toBe("15,9 Tage");
  });

  it("uses the locale's decimal separator: '.' in English, ',' in fr/es/it/de", () => {
    expect(humanizeOrbitalPeriod(10759.22, "en")).toBe("29.5 years");
    expect(humanizeOrbitalPeriod(10759.22, "es")).toBe("29,5 años");
    expect(humanizeOrbitalPeriod(10759.22, "it")).toBe("29,5 anni");
    expect(humanizeRotation(382.6896, "en")).toBe("15.9 days");
    expect(humanizeRotation(382.6896, "fr")).toBe("15,9 jours");
  });

  it("uses the same unit symbols in every locale", () => {
    for (const locale of ["en", "fr", "es", "it", "de"] as const) {
      expect(formatRadius(0.055, locale)).toBe("55 m");
      expect(humanizeRotation(1.5492, locale)).toBe("93 min");
    }
  });

  it("labels body types", () => {
    expect(typeLabel("dwarfPlanet", "fr")).toBe("planète naine");
    expect(typeLabel("satellite", "es")).toBe("satélite");
    expect(typeLabel("star", "it")).toBe("stella");
  });
});

describe("buildPanelContent", () => {
  it("planet: facts in display order, moons listed, distance from the Sun", () => {
    const saturn = body({
      id: "saturn",
      name: "Saturne",
      radiusKm: 58232,
      rotationPeriodHours: 10.656222,
      semiMajorAxisKm: 1433530000,
      orbitalPeriodDays: 10759.22,
      color: "#e3c27a",
    });
    const c = buildPanelContent(saturn, { parentName: null, moonNames: ["Mimas", "Titan"] }, "fr");
    expect(c.name).toBe("Saturne");
    expect(c.typeLabel).toBe("planète");
    expect(c.color).toBe("#e3c27a");
    expect(c.facts).toEqual([
      { key: "composition", label: "Composition", value: "comp" },
      { key: "radius", label: "Rayon", value: `58${NNBSP}232 km` },
      { key: "orbitalPeriod", label: "Période orbitale", value: "29,5 ans" },
      { key: "dayLength", label: "Durée du jour (rotation)", value: "11 heures" },
      {
        key: "distance",
        label: "Distance au Soleil",
        value: `1${NNBSP}433${NNBSP}530${NNBSP}000 km`,
      },
      { key: "moons", label: "Lunes", value: "Mimas, Titan" },
    ]);
    expect(c.showLocalTime).toBe(false);
  });

  it("moon: distance from its parent, no moons row", () => {
    const titan = body({ id: "titan", name: "Titan", type: "moon", parentId: "saturn" });
    const c = buildPanelContent(titan, { parentName: "Saturn", moonNames: [] }, "de");
    expect(c.typeLabel).toBe("Mond");
    expect(c.facts.find((f) => f.key === "distance")?.label).toBe("Abstand zu Saturn");
    expect(c.facts.some((f) => f.key === "moons")).toBe(false);
  });

  it("falls back to the parent id when the parent name is unknown", () => {
    const iss = body({ id: "iss", type: "satellite", parentId: "earth" });
    const c = buildPanelContent(iss, { parentName: null, moonNames: [] }, "en");
    expect(c.facts.find((f) => f.key === "distance")?.label).toBe("Distance from earth");
  });

  it("iss: small radius in meters, periods in minutes", () => {
    const iss = body({
      id: "iss",
      name: "ISS",
      type: "satellite",
      parentId: "earth",
      radiusKm: 0.055,
      rotationPeriodHours: 1.5492076620983664,
      orbitalPeriodDays: 0.0645503192540986,
      semiMajorAxisKm: 6796,
    });
    const c = buildPanelContent(iss, { parentName: "Terre", moonNames: [] }, "fr");
    expect(c.typeLabel).toBe("satellite");
    expect(c.facts.filter((f) => f.key !== "composition")).toEqual([
      { key: "radius", label: "Rayon", value: "55 m" },
      { key: "orbitalPeriod", label: "Période orbitale", value: "93 min" },
      { key: "dayLength", label: "Durée du jour (rotation)", value: "93 min" },
      { key: "distance", label: "Distance à Terre", value: `6${NNBSP}796 km` },
    ]);
  });

  it("sun: no orbital period, no distance row", () => {
    const sun = body({
      id: "sun",
      type: "star",
      parentId: null,
      semiMajorAxisKm: null,
      orbitalPeriodDays: null,
    });
    const c = buildPanelContent(sun, { parentName: null, moonNames: [] }, "en");
    expect(c.facts.map((f) => f.key)).toEqual(["composition", "radius", "dayLength"]);
  });

  it("earth: flags the live local-time row", () => {
    const earth = body({ id: "earth" });
    expect(
      buildPanelContent(earth, { parentName: null, moonNames: ["Moon"] }, "en").showLocalTime,
    ).toBe(true);
  });
});

describe("panelContextFor", () => {
  const sun = body({
    id: "sun",
    name: "Soleil",
    type: "star",
    parentId: null,
    semiMajorAxisKm: null,
  });
  const earth = body({ id: "earth", name: "Terre", parentId: "sun" });
  const moon = body({
    id: "moon",
    name: "Lune",
    type: "moon",
    parentId: "earth",
    semiMajorAxisKm: 384_400,
  });
  const iss = body({
    id: "iss",
    name: "ISS",
    type: "satellite",
    parentId: "earth",
    semiMajorAxisKm: 6_797,
  });
  const saturn = body({ id: "saturn", name: "Saturne", parentId: "sun" });
  const titan = body({
    id: "titan",
    name: "Titan",
    type: "moon",
    parentId: "saturn",
    semiMajorAxisKm: 1_221_870,
  });
  const mimas = body({
    id: "mimas",
    name: "Mimas",
    type: "moon",
    parentId: "saturn",
    semiMajorAxisKm: 185_539,
  });
  const all = [sun, earth, moon, iss, saturn, titan, mimas];

  it("lists a planet's moons nearest first, without satellites", () => {
    expect(panelContextFor(saturn, all)).toEqual({
      parentName: "Soleil",
      moonNames: ["Mimas", "Titan"],
    });
    expect(panelContextFor(earth, all).moonNames).toEqual(["Lune"]);
  });

  it("gives a moon or the ISS its parent's localized name and no moons", () => {
    expect(panelContextFor(titan, all)).toEqual({ parentName: "Saturne", moonNames: [] });
    expect(panelContextFor(iss, all)).toEqual({ parentName: "Terre", moonNames: [] });
    expect(panelContextFor(sun, all)).toEqual({ parentName: null, moonNames: [] });
  });
});
