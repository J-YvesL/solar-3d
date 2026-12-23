import { describe, expect, it } from "vitest";
import {
  formatInteger,
  formatRadius,
  humanizeOrbitalPeriod,
  humanizeRotation,
  typeLabel,
} from "./format";

const NNBSP = "\u202F";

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
