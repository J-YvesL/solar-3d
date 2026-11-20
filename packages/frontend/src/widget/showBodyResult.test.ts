import { describe, expect, it } from "vitest";
import { parseShowBodyResult } from "./showBodyResult";

const valid = {
  epochIso: "2026-11-19T21:00:00.000Z",
  lang: "fr",
  body: { id: "mars", name: "Mars", type: "planet", parentId: "sun", radiusKm: 3389.5 },
  parent: { id: "sun", name: "Soleil" },
  moons: [
    { id: "phobos", name: "Phobos" },
    { id: "deimos", name: "Déimos" },
  ],
  panel: { name: "Mars", facts: [] },
};

describe("parseShowBodyResult", () => {
  it("reads a show_body result", () => {
    const result = parseShowBodyResult(valid);
    expect(result?.lang).toBe("fr");
    expect(result?.body.id).toBe("mars");
    expect(result?.parent).toEqual({ id: "sun", name: "Soleil" });
    expect(result?.moons.map((m) => m.name)).toEqual(["Phobos", "Déimos"]);
  });

  it("accepts a body without parent (the Sun)", () => {
    expect(parseShowBodyResult({ ...valid, parent: null })?.parent).toBeNull();
  });

  it("rejects missing or malformed content", () => {
    expect(parseShowBodyResult(undefined)).toBeNull();
    expect(parseShowBodyResult({ ...valid, lang: "pt" })).toBeNull();
    expect(parseShowBodyResult({ ...valid, body: { id: "mars" } })).toBeNull();
    expect(parseShowBodyResult({ ...valid, moons: [{ id: 1 }] })).toBeNull();
    expect(parseShowBodyResult({ ...valid, panel: undefined })).toBeNull();
    expect(parseShowBodyResult({ latitudeDeg: 12 })).toBeNull();
  });
});
