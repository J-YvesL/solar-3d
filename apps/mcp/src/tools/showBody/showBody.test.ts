import { describe, expect, it } from "vitest";
import type { Locale } from "@solar/types";
import { showBodyResultSchema } from "@solar/types/dto";
import {
  SUPPORTED_LOCALES,
  buildPanelContent,
  localizeBodies,
  panelContextFor,
} from "@solar/body-card";
import { computeBodyStates } from "@solar/ephemeris";
import { showBody } from "./showBody.mappers";
import { showBodyInput } from "./showBody.schemas";
import { panelText } from "./showBody.text";

const DATE = new Date("2026-06-12T20:00:00Z");
const BASE = "https://solar.jynfra.com";

async function bodiesIn(lang: Locale) {
  return localizeBodies(computeBodyStates(DATE), lang);
}

describe("show_body — input", () => {
  it("accepts every body id of the data table and defaults lang to en", () => {
    expect(showBodyInput.parse({ bodyId: "saturn" })).toEqual({ bodyId: "saturn", lang: "en" });
    expect(showBodyInput.safeParse({ bodyId: "iss", lang: "de" }).success).toBe(true);
  });

  it("rejects an unknown id, an unsupported lang and an invalid date", () => {
    expect(showBodyInput.safeParse({ bodyId: "vulcan" }).success).toBe(false);
    expect(showBodyInput.safeParse({ bodyId: "earth", lang: "pt" }).success).toBe(false);
    expect(showBodyInput.safeParse({ bodyId: "earth", date: "yesterday" }).success).toBe(false);
  });
});

describe("show_body — result schema", () => {
  it("lists the supported locales, in the same order", () => {
    expect(showBodyResultSchema.shape.lang.options).toEqual(SUPPORTED_LOCALES);
  });
});

describe("show_body — result", () => {
  it("matches the output schema, with parent and moons nearest first", async () => {
    const out = showBody(await bodiesIn("fr"), "saturn", "fr", DATE, BASE);
    expect(() => showBodyResultSchema.parse(out)).not.toThrow();
    expect(out.body.name).toBe("Saturne");
    expect(out.parent).toEqual({ id: "sun", name: "Soleil" });
    expect(out.moons.map((m) => m.id)).toEqual([
      "mimas",
      "enceladus",
      "tethys",
      "dione",
      "rhea",
      "titan",
      "iapetus",
    ]);
    expect(out.epochIso).toBe("2026-06-12T20:00:00.000Z");
  });

  it("copies only the DTO fields of the model", async () => {
    const bodies = (await bodiesIn("en")).map((b) => ({
      ...b,
      internal: "secret",
      info: { ...b.info, internal: "secret" },
    }));
    const out = showBody(bodies, "mars", "en", DATE, BASE);
    expect(JSON.stringify(out)).not.toContain("secret");
  });

  it("a moon names its parent and lists no moons; the ISS is not a moon of Earth", async () => {
    const titan = showBody(await bodiesIn("en"), "titan", "en", DATE, BASE);
    expect(titan.parent).toEqual({ id: "saturn", name: "Saturn" });
    expect(titan.moons).toEqual([]);
    const earth = showBody(await bodiesIn("en"), "earth", "en", DATE, BASE);
    expect(earth.moons.map((m) => m.id)).toEqual(["moon"]);
  });

  it("lights a body from its own orbit, a moon or the ISS from its parent's, the Sun not at all", async () => {
    const bodies = await bodiesIn("en");
    const orbitOf = (id: string) => {
      const b = bodies.find((x) => x.id === id);
      return { orbitalAngleDeg: b?.orbitalAngleDeg, inclinationDeg: b?.inclinationDeg };
    };
    expect(showBody(bodies, "saturn", "en", DATE, BASE).sunOrbit).toEqual(orbitOf("saturn"));
    expect(showBody(bodies, "titan", "en", DATE, BASE).sunOrbit).toEqual(orbitOf("saturn"));
    expect(showBody(bodies, "iss", "en", DATE, BASE).sunOrbit).toEqual(orbitOf("earth"));
    expect(showBody(bodies, "sun", "en", DATE, BASE).sunOrbit).toBeNull();
    expect(showBody(bodies, "mars", "en", DATE, BASE).assetBaseUrl).toBe(BASE);
  });

  it.each(["en", "fr", "es", "it", "de"] as const)(
    "%s: the panel and the text fallback carry exactly the site's facts",
    async (lang) => {
      const bodies = await bodiesIn(lang);
      for (const id of ["saturn", "titan", "iss", "earth"]) {
        const body = bodies.find((b) => b.id === id);
        if (body === undefined) throw new Error(id);
        const site = buildPanelContent(body, panelContextFor(body, bodies), lang);
        const out = showBody(bodies, id, lang, DATE, BASE);
        expect(out.panel).toEqual(site);
        const text = panelText(out.panel);
        for (const fact of site.facts) expect(text).toContain(`${fact.label}: ${fact.value}`);
        expect(text).toContain(site.description);
        expect(text).toContain(site.funFact);
      }
    },
  );

  it("the ISS card uses the small-value units", async () => {
    const text = panelText(showBody(await bodiesIn("fr"), "iss", "fr", DATE, BASE).panel);
    expect(text).toContain("Rayon: 55 m");
    expect(text).toMatch(/Période orbitale: \d+ min/);
  });
});
