import { afterEach, describe, expect, it, vi } from "vitest";
import type { BodiesResponse, BodyDto } from "@solar/types";
import { bodiesResponseSchema, errorResponseSchema } from "@solar/types/dto";
import { resetTleCache } from "@solar/worker-kit";
import type { Bindings } from "#src/types/env";
import { createApp } from "#src/app";

const app = createApp();

/**
 * GET through the Hono app (no port, no network); bindings default to none → TLE offline.
 * The response must be a 200 that matches the schema, without any extra field.
 */
async function getBodies(path: string, env?: Bindings): Promise<BodiesResponse> {
  const res = await app.request(path, {}, env);
  expect(res.status).toBe(200);
  const json: unknown = await res.json();
  const body = bodiesResponseSchema.parse(json);
  expect(json).toEqual(body);
  return body;
}

/** The error message of a request expected to be a 400. */
async function getBadRequest(path: string): Promise<string> {
  const res = await app.request(path);
  expect(res.status).toBe(400);
  return errorResponseSchema.parse(await res.json()).error;
}

/** The body with this id; fails the test when it is missing. */
function byId(bodies: BodyDto[], id: string): BodyDto {
  const body = bodies.find((b) => b.id === id);
  if (body === undefined) throw new Error(`body ${id} missing from the response`);
  return body;
}

afterEach(() => {
  resetTleCache();
  vi.unstubAllGlobals();
});

describe("GET /api/bodies", () => {
  it("15: 200, 32 bodies, valid epochIso, planet/moon/satellite angles in [0, 360)", async () => {
    const res = await getBodies("/api/bodies");
    expect(res.bodies).toHaveLength(32);
    expect(Number.isNaN(new Date(res.epochIso).getTime())).toBe(false);
    for (const body of res.bodies) {
      if (body.type !== "star") {
        expect(body.orbitalAngleDeg).toBeGreaterThanOrEqual(0);
        expect(body.orbitalAngleDeg).toBeLessThan(360);
      }
    }
  });

  it("a successful response may be reused for 30 s; an error is not cached", async () => {
    expect((await app.request("/api/bodies")).headers.get("cache-control")).toBe("max-age=30");
    expect((await app.request("/api/bodies?date=nope")).headers.get("cache-control")).toBeNull();
  });

  it("16: ?date=2000-01-01T12:00:00Z → Earth orbitalAngleDeg ≈ 100.380", async () => {
    const res = await getBodies("/api/bodies?date=2000-01-01T12:00:00Z");
    const earth = byId(res.bodies, "earth");
    expect(earth.orbitalAngleDeg).toBeCloseTo(100.38, 2);
  });

  it("17: invalid date → 400 with error message", async () => {
    expect(await getBadRequest("/api/bodies?date=banana")).toBe("Invalid date");
  });

  it("a repeated parameter is a 400 with the parameter's message", async () => {
    expect(await getBadRequest("/api/bodies?date=2026-01-01&date=2027-01-01")).toBe("Invalid date");
    expect(await getBadRequest("/api/bodies?lang=fr&lang=en")).toBe("Invalid lang");
  });

  it("18: ?lang=fr → Earth name = Terre, French description, same orbitalAngleDeg", async () => {
    const date = "2000-01-01T12:00:00Z";
    const resFr = await getBodies(`/api/bodies?lang=fr&date=${date}`);
    const resEn = await getBodies(`/api/bodies?date=${date}`);
    const earth = byId(resFr.bodies, "earth");
    expect(earth.name).toBe("Terre");
    expect(earth.info.description).not.toBe(byId(resEn.bodies, "earth").info.description);
    expect(earth.orbitalAngleDeg).toBeCloseTo(
      byId(resEn.bodies, "earth").orbitalAngleDeg ?? Number.NaN,
      5,
    );
  });

  it("19: ?lang=pt → 400 Invalid lang; invalid date still wins over invalid lang", async () => {
    expect(await getBadRequest("/api/bodies?lang=pt")).toBe("Invalid lang");
    expect(await getBadRequest("/api/bodies?lang=pt&date=banana")).toBe("Invalid date");
  });

  it("an empty date or lang counts as absent", async () => {
    const res = await getBodies("/api/bodies?date=&lang=");
    expect(byId(res.bodies, "earth").name).toBe("Earth");
  });

  it("20: default and ?lang=en return byte-identical bodies for the same date", async () => {
    const date = "2000-01-01T12:00:00Z";
    const resDefault = await getBodies(`/api/bodies?date=${date}`);
    const resEn = await getBodies(`/api/bodies?lang=en&date=${date}`);
    expect(resEn.bodies).toEqual(resDefault.bodies);
  });

  it("24: ISS entry is valid; non-satellites have nodeLonDeg === null (S23)", async () => {
    const res = await getBodies("/api/bodies");
    const iss = byId(res.bodies, "iss");
    expect(iss.type).toBe("satellite");
    expect(iss.parentId).toBe("earth");
    expect(iss.orbitalAngleDeg).toBeGreaterThanOrEqual(0);
    expect(iss.orbitalAngleDeg).toBeLessThan(360);
    // Ecliptic-frame inclination after the equatorial→ecliptic conversion (S27):
    // i′ ∈ [i − ε, i + ε] = [~28°, ~75°] depending on the RAAN.
    expect(iss.inclinationDeg).toBeGreaterThanOrEqual(28);
    expect(iss.inclinationDeg).toBeLessThanOrEqual(76);
    expect(iss.nodeLonDeg).toBeGreaterThanOrEqual(0);
    expect(iss.nodeLonDeg).toBeLessThan(360);
    expect(iss.semiMajorAxisKm).toBeGreaterThanOrEqual(6600);
    expect(iss.semiMajorAxisKm).toBeLessThanOrEqual(6900);
    expect(iss.rotationAngleDeg).toBeCloseTo(iss.orbitalAngleDeg ?? Number.NaN, 5);
    // Every non-satellite body has nodeLonDeg === null
    for (const body of res.bodies) {
      if (body.type !== "satellite") {
        expect(body.nodeLonDeg, `${body.id} should have nodeLonDeg null`).toBeNull();
      }
    }
  });

  it("25: offline fallback — ISS served from committed snapshot; route returns 200 (S23)", async () => {
    // Online mode (explicit opt-in binding) with every network source failing.
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    resetTleCache();
    const res = await getBodies("/api/bodies", { ISS_TLE_OFFLINE: "0" });
    const iss = byId(res.bodies, "iss");
    expect(iss.type).toBe("satellite");
    expect(iss.orbitalAngleDeg).toBeGreaterThanOrEqual(0);
    expect(iss.orbitalAngleDeg).toBeLessThan(360);
  });
});

describe("/api rate limit", () => {
  const init = { headers: { "cf-connecting-ip": "203.0.113.9" } };

  it("returns 429 with Retry-After when the client's budget is spent", async () => {
    const keys: string[] = [];
    const limiter = {
      limit: ({ key }: { key: string }) => {
        keys.push(key);
        return Promise.resolve({ success: false });
      },
    };
    const res = await app.request("/api/bodies", init, { API_RATE_LIMITER: limiter });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(await res.json()).toEqual({ error: "Rate limit exceeded" });
    expect(keys).toEqual(["203.0.113.9"]);
  });

  it("serves the request when the budget allows it or the limiter fails", async () => {
    const ok = { limit: () => Promise.resolve({ success: true }) };
    expect((await app.request("/api/health", init, { API_RATE_LIMITER: ok })).status).toBe(200);
    const broken = { limit: () => Promise.reject(new Error("down")) };
    expect((await app.request("/api/health", init, { API_RATE_LIMITER: broken })).status).toBe(200);
  });
});

describe("GET /api/openapi.json", () => {
  it("documents the routes, their parameters and their responses", async () => {
    const res = await app.request("/api/openapi.json");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      openapi: "3.1.0",
      paths: {
        "/api/health": {
          get: {
            operationId: "getHealth",
            responses: { 200: {}, 429: { headers: { "Retry-After": {} } } },
          },
        },
        "/api/bodies": {
          get: {
            operationId: "getBodies",
            parameters: [
              { name: "date", in: "query", required: false, schema: { type: "string" } },
              { name: "lang", in: "query", required: false, schema: { type: "string" } },
            ],
            responses: {
              200: { headers: { "Cache-Control": {} } },
              400: {},
              429: { headers: { "Retry-After": {} } },
            },
          },
        },
      },
      components: { schemas: { Body: {}, BodiesResponse: {}, ErrorResponse: {} } },
    });
  });

  it("may be reused for 1 h; a 429 is not cached", async () => {
    const res = await app.request("/api/openapi.json");
    expect(res.headers.get("cache-control")).toBe("max-age=3600");
    const spent = { limit: () => Promise.resolve({ success: false }) };
    const refused = await app.request("/api/openapi.json", {}, { API_RATE_LIMITER: spent });
    expect(refused.status).toBe(429);
    expect(refused.headers.get("cache-control")).toBeNull();
  });
});
