import { describe, expect, it } from "vitest";
import { parseShowBodyResult } from "./showBodyResult";

const valid = {
  epochIso: "2026-11-19T21:00:00.000Z",
  lang: "fr",
  body: {
    id: "mars",
    name: "Mars",
    type: "planet",
    parentId: null,
    radiusKm: 3389.5,
    rotationPeriodHours: 24.6229,
    axialTiltDeg: 25.19,
    poleEclipticLonDeg: 352.9,
    color: "#C1440E",
    semiMajorAxisKm: 227_939_200,
    eccentricity: 0.0934,
    inclinationDeg: 1.85,
    nodeLonDeg: null,
    orbitalPeriodDays: 686.98,
    orbitalAngleDeg: 112.4,
    rotationAngleDeg: 40,
    info: { description: "La planète rouge.", composition: "Roche", funFact: "Olympus Mons." },
  },
  parent: { id: "sun", name: "Soleil" },
  moons: [
    { id: "phobos", name: "Phobos" },
    { id: "deimos", name: "Déimos" },
  ],
  panel: {
    name: "Mars",
    typeLabel: "Planète",
    color: "#C1440E",
    description: "La planète rouge.",
    facts: [{ key: "radius", label: "Rayon", value: "3 390 km" }],
    funFact: "Olympus Mons.",
    showLocalTime: false,
  },
  sunOrbit: { orbitalAngleDeg: 112.4, inclinationDeg: 1.85 },
  assetBaseUrl: "https://solar.jynfra.com",
};

describe("parseShowBodyResult", () => {
  it("reads a show_body result", () => {
    const result = parseShowBodyResult(valid);
    expect(result?.lang).toBe("fr");
    expect(result?.body.id).toBe("mars");
    expect(result?.parent).toEqual({ id: "sun", name: "Soleil" });
    expect(result?.moons.map((m) => m.name)).toEqual(["Phobos", "Déimos"]);
    expect(result?.sunOrbit).toEqual({ orbitalAngleDeg: 112.4, inclinationDeg: 1.85 });
    expect(result?.assetBaseUrl).toBe("https://solar.jynfra.com");
  });

  it("accepts the Sun: no parent, no orbit around the Sun", () => {
    const sun = parseShowBodyResult({ ...valid, parent: null, sunOrbit: null });
    expect(sun?.parent).toBeNull();
    expect(sun?.sunOrbit).toBeNull();
  });

  it("rejects missing or malformed content", () => {
    expect(parseShowBodyResult(undefined)).toBeNull();
    expect(parseShowBodyResult({ ...valid, lang: "pt" })).toBeNull();
    expect(parseShowBodyResult({ ...valid, body: { id: "mars" } })).toBeNull();
    expect(parseShowBodyResult({ ...valid, moons: [{ id: 1 }] })).toBeNull();
    expect(parseShowBodyResult({ ...valid, panel: undefined })).toBeNull();
    expect(parseShowBodyResult({ ...valid, body: { ...valid.body, type: "comet" } })).toBeNull();
    expect(
      parseShowBodyResult({ ...valid, panel: { ...valid.panel, facts: [{ key: 1 }] } }),
    ).toBeNull();
    expect(parseShowBodyResult({ latitudeDeg: 12 })).toBeNull();
    expect(parseShowBodyResult({ ...valid, assetBaseUrl: undefined })).toBeNull();
    expect(parseShowBodyResult({ ...valid, sunOrbit: { orbitalAngleDeg: "1" } })).toBeNull();
  });
});
