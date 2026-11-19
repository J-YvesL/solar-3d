import { describe, expect, it } from "vitest";
import type { BodyDto } from "../bodies";
import { buildPanelContent } from "./panelContent";
import { formatInteger, humanizeOrbitalPeriod, humanizeRotation, typeLabel } from "./format";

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

  it("humanizes orbital periods: hours < 2 d, days < 730 d, else years", () => {
    expect(humanizeOrbitalPeriod(0.0645, "en")).toBe("2 hours");
    expect(humanizeOrbitalPeriod(15.9454, "de")).toBe("16 Tage");
    expect(humanizeOrbitalPeriod(10759.22, "fr")).toBe("29.5 ans");
  });

  it("humanizes rotation: hours < 48 h, else days with 1 decimal", () => {
    expect(humanizeRotation(10.656, "fr")).toBe("11 heures");
    expect(humanizeRotation(382.6896, "de")).toBe("15.9 Tage");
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
      { key: "orbitalPeriod", label: "Période orbitale", value: "29.5 ans" },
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
