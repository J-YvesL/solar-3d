import { describe, expect, it } from "vitest";
import type { Body } from "@solar/types";
import { buildPanelContent, panelContextFor } from "./panelContent";

const NNBSP = "\u202F";

function body(overrides: Partial<Body>): Body {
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
