import { describe, expect, it } from "vitest";
import { buildPanelContent, panelContextFor, type Locale } from "@solar/shared/text";
import { computeBodyStates } from "../../ephemeris/state";
import { localizeBodies } from "../../data/localize";
import { panelText, showBody, showBodyInput, showBodyOutput } from "./showBody";

const DATE = new Date("2026-06-12T20:00:00Z");

async function bodiesIn(lang: Locale) {
  return localizeBodies(await computeBodyStates(DATE), lang);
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

describe("show_body — result", () => {
  it("matches the output schema, with parent and moons nearest first", async () => {
    const out = showBody(await bodiesIn("fr"), "saturn", "fr", DATE);
    expect(() => showBodyOutput.parse(out)).not.toThrow();
    expect(out.body.name).toBe("Saturne");
    expect(out.parent).toEqual({ id: "sun", name: "Soleil" });
    expect(out.moons.map((m) => m.id)).toEqual(["mimas", "enceladus", "tethys", "dione", "rhea", "titan", "iapetus"]);
    expect(out.epochIso).toBe("2026-06-12T20:00:00.000Z");
  });

  it("a moon names its parent and lists no moons; the ISS is not a moon of Earth", async () => {
    const titan = showBody(await bodiesIn("en"), "titan", "en", DATE);
    expect(titan.parent).toEqual({ id: "saturn", name: "Saturn" });
    expect(titan.moons).toEqual([]);
    const earth = showBody(await bodiesIn("en"), "earth", "en", DATE);
    expect(earth.moons.map((m) => m.id)).toEqual(["moon"]);
  });

  it.each(["en", "fr", "es", "it", "de"] as const)(
    "%s: the panel and the text fallback carry exactly the site's facts",
    async (lang) => {
      const bodies = await bodiesIn(lang);
      for (const id of ["saturn", "titan", "iss", "earth"]) {
        const body = bodies.find((b) => b.id === id);
        if (body === undefined) throw new Error(id);
        const site = buildPanelContent(body, panelContextFor(body, bodies), lang);
        const out = showBody(bodies, id, lang, DATE);
        expect(out.panel).toEqual(site);
        const text = panelText(out.panel);
        for (const fact of site.facts) expect(text).toContain(`${fact.label}: ${fact.value}`);
        expect(text).toContain(site.description);
        expect(text).toContain(site.funFact);
      }
    },
  );

  it("the ISS card uses the small-value units", async () => {
    const text = panelText(showBody(await bodiesIn("fr"), "iss", "fr", DATE).panel);
    expect(text).toContain("Rayon: 55 m");
    expect(text).toMatch(/Période orbitale: \d+ min/);
  });
});
