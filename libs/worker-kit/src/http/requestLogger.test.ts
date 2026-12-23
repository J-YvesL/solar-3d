import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requestLogger } from "./requestLogger";

afterEach(() => vi.restoreAllMocks());

describe("requestLogger", () => {
  it("logs the method, path and status, never the query string", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const app = new Hono();
    app.use(requestLogger);
    app.get("/api/ok", (c) => c.text("ok"));

    await app.request("/api/ok?token=private");
    await app.request("/api/missing?token=private");

    const lines = [...info.mock.calls, ...warn.mock.calls].map(([line]) => String(line));
    expect(lines).toHaveLength(4);
    expect(lines.some((line) => line.includes("response GET /api/ok 200"))).toBe(true);
    expect(lines.some((line) => line.includes("response GET /api/missing 404"))).toBe(true);
    expect(lines.join("\n")).not.toContain("private");
  });
});
