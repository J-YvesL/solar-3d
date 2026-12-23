import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "#src/app";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("API errors", () => {
  it("an unknown URL is a JSON 404", async () => {
    const res = await createApp().request("/api/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it("an unexpected error is a JSON 500, logged but not exposed", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp();
    app.get("/api/boom", () => {
      throw new Error("secret detail");
    });
    const res = await app.request("/api/boom");
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(JSON.stringify({ error: "Internal server error" }));
    expect(log).toHaveBeenCalledWith(expect.stringContaining("secret detail"));
  });
});
