import { describe, expect, it } from "vitest";
import { snapshotTle } from "@solar/ephemeris";
import { whereIsIss } from "./whereIsIss.mappers";
import { whereIsIssText } from "./whereIsIss.text";

describe("whereIsIss — pure result", () => {
  const ORIGIN = "https://solar.jynfra.com";
  const meta = {
    tle: snapshotTle(),
    origin: "snapshot",
    fetchedAt: null,
  } as const;

  it("a recent TLE gets the short accuracy note; an old one warns", () => {
    const epoch = meta.tle.epochDate.getTime();
    expect(whereIsIss(meta, new Date(epoch + 3_600_000), true, ORIGIN).accuracyNote).toMatch(
      /about 100 km/,
    );
    expect(whereIsIss(meta, new Date(epoch + 30 * 86_400_000), false, ORIGIN).accuracyNote).toMatch(
      /30 days/,
    );
  });

  it("text uses N/S and E/W hemispheres", () => {
    const out = whereIsIss(meta, meta.tle.epochDate, false, ORIGIN);
    const text = whereIsIssText(out);
    expect(text).toMatch(/latitude \d+\.\d{2}° [NS], longitude \d+\.\d{2}° [EW]/);
  });
});
