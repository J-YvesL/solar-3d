import { describe, expect, it } from "vitest";
import { textureNamesFor } from "./textureNames";

describe("textureNamesFor", () => {
  it("lists the maps one body needs: surface, plus rings or night lights and clouds", () => {
    expect(textureNamesFor("mars")).toEqual(["mars"]);
    expect(textureNamesFor("saturn")).toEqual(["saturn", "saturn-ring"]);
    expect(textureNamesFor("earth")).toEqual(["earth", "earth-night", "earth-clouds"]);
    expect(textureNamesFor("titan")).toEqual([]);
    expect(textureNamesFor("iss")).toEqual([]);
  });
});
