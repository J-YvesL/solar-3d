import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "#src/app";

afterEach(() => {
  vi.restoreAllMocks();
});

/** The security headers of a response, and its status. */
function summary(res: Response) {
  return {
    status: res.status,
    nosniff: res.headers.get("x-content-type-options"),
    hsts: res.headers.get("strict-transport-security"),
  };
}

const expected = (status: number) => ({ status, nosniff: "nosniff", hsts: "max-age=31536000" });

describe("API security headers", () => {
  it.each([
    ["/api/health", 200],
    ["/api/bodies", 200],
    ["/api/openapi.json", 200],
    ["/api/bodies?date=nope", 400],
    ["/api/nope", 404],
  ])("%s answers %i with them", async (path, status) => {
    expect(summary(await createApp().request(path))).toEqual(expected(status));
  });

  it("are on a 429", async () => {
    const spent = { limit: () => Promise.resolve({ success: false }) };
    const res = await createApp().request("/api/bodies", {}, { API_RATE_LIMITER: spent });
    expect(summary(res)).toEqual(expected(429));
  });

  it("are on a 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp();
    app.get("/api/boom", () => {
      throw new Error("boom");
    });
    expect(summary(await app.request("/api/boom"))).toEqual(expected(500));
  });
});
