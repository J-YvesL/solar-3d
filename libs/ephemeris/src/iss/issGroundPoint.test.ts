import { describe, expect, it } from "vitest";
import { greenwichSiderealDeg, issGroundPoint, issGroundTrack, subpoint } from "./issGroundPoint";
import { parseTle } from "./tle";
import { SNAPSHOT_LINE1, SNAPSHOT_LINE2 } from "#src/data/issTle";
import { normalize180 } from "#src/math/angles";

const J2000 = new Date("2000-01-01T12:00:00Z");

describe("issGroundPoint", () => {
  it("u = 0 → on the equator, longitude = Ω − θ", () => {
    const p = subpoint({ inclinationDeg: 51.6, raanDeg: 100, argLatDeg: 0 }, 30);
    expect(p.latitudeDeg).toBeCloseTo(0, 9);
    expect(p.longitudeDeg).toBeCloseTo(70, 9);
  });

  it("u = 90° → latitude = inclination (northernmost point), 90° east of the node", () => {
    const p = subpoint({ inclinationDeg: 51.6, raanDeg: 0, argLatDeg: 90 }, 0);
    expect(p.latitudeDeg).toBeCloseTo(51.6, 9);
    expect(p.longitudeDeg).toBeCloseTo(90, 9);
  });

  it("u = 270° → latitude = −inclination", () => {
    const p = subpoint({ inclinationDeg: 51.6, raanDeg: 0, argLatDeg: 270 }, 0);
    expect(p.latitudeDeg).toBeCloseTo(-51.6, 9);
  });

  it("longitude is normalised to −180..180 for any unwrapped angles", () => {
    const p = subpoint({ inclinationDeg: 51.6, raanDeg: 3 * 360 + 170, argLatDeg: 5 * 360 }, -40);
    expect(p.longitudeDeg).toBeCloseTo(-150, 9);
    for (const deg of [-720, -181, -180, 0, 180, 181, 539, 1e6]) {
      const n = normalize180(deg);
      expect(n).toBeGreaterThan(-180.000001);
      expect(n).toBeLessThanOrEqual(180);
    }
  });

  it("Greenwich sidereal angle: GMST anchor at J2000, +~0.9856°/day drift vs solar time", () => {
    expect(greenwichSiderealDeg(J2000)).toBeCloseTo(280.46, 1);
    const oneSolarDay = new Date(J2000.getTime() + 86_400_000);
    expect(greenwichSiderealDeg(oneSolarDay)).toBeCloseTo(280.46 + 0.9856, 1);
  });

  it("snapshot TLE: plausible ISS figures, latitude bounded by the inclination", () => {
    const tle = parseTle(SNAPSHOT_LINE1, SNAPSHOT_LINE2);
    for (let h = 0; h < 24; h += 1) {
      const p = issGroundPoint(tle, new Date(tle.epochDate.getTime() + h * 3_600_000));
      expect(Math.abs(p.latitudeDeg)).toBeLessThanOrEqual(tle.inclination + 1e-9);
      expect(p.altitudeKm).toBeGreaterThan(350);
      expect(p.altitudeKm).toBeLessThan(450);
      expect(p.speedKmS).toBeGreaterThan(7.5);
      expect(p.speedKmS).toBeLessThan(7.8);
      expect(p.orbitalPeriodMin).toBeGreaterThan(90);
      expect(p.orbitalPeriodMin).toBeLessThan(94);
    }
  });

  it("ground track moves west by ~22.5–23° of longitude per orbit (Earth turns underneath)", () => {
    const tle = parseTle(SNAPSHOT_LINE1, SNAPSHOT_LINE2);
    const t0 = tle.epochDate;
    const p0 = issGroundPoint(tle, t0);
    const periodMs = p0.orbitalPeriodMin * 60_000;
    const p1 = issGroundPoint(tle, new Date(t0.getTime() + periodMs));
    expect(p1.latitudeDeg).toBeCloseTo(p0.latitudeDeg, 0);
    const shift = normalize180(p1.longitudeDeg - p0.longitudeDeg);
    expect(shift).toBeLessThan(-22);
    expect(shift).toBeGreaterThan(-24);
  });
});

describe("issGroundTrack", () => {
  const tle = parseTle(SNAPSHOT_LINE1, SNAPSHOT_LINE2);
  const start = Date.UTC(2026, 5, 12, 0, 0, 0);

  it("one point per step, both ends included, matching issGroundPoint", () => {
    const track = issGroundTrack(tle, start, start + 90 * 60_000, 60_000);
    expect(track).toHaveLength(91);
    expect(track[0]?.timeMs).toBe(start);
    expect(track.at(-1)?.timeMs).toBe(start + 90 * 60_000);
    const mid = track[45];
    const point = issGroundPoint(tle, new Date(start + 45 * 60_000));
    expect(mid?.latitudeDeg).toBeCloseTo(point.latitudeDeg, 9);
    expect(mid?.longitudeDeg).toBeCloseTo(point.longitudeDeg, 9);
  });

  it("consecutive points a minute apart are close, except across the antimeridian", () => {
    const track = issGroundTrack(tle, start, start + 3 * 3_600_000, 60_000);
    for (let k = 1; k < track.length; k++) {
      const a = track[k - 1];
      const b = track[k];
      if (a === undefined || b === undefined) continue;
      expect(Math.abs(b.latitudeDeg - a.latitudeDeg)).toBeLessThan(4.5);
      const dLon = Math.abs(b.longitudeDeg - a.longitudeDeg);
      expect(dLon < 6 || dLon > 354).toBe(true);
    }
  });

  it("empty for a non-positive step or a reversed range", () => {
    expect(issGroundTrack(tle, start, start + 60_000, 0)).toEqual([]);
    expect(issGroundTrack(tle, start + 60_000, start, 1_000)).toEqual([]);
  });
});
