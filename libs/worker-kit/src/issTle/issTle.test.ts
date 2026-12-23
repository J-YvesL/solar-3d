import { afterEach, describe, expect, it, vi } from "vitest";
import { getIssTle, getIssTleWithMeta, resetTleCache } from "./issTle";

// Reference TLE from doc 02 step E, with its line-1 checksum corrected (a fetched TLE is
// validated, checksum included).
const REF_LINE1 = "1 25544U 98067A   24001.50000000  .00016717  00000-0  30571-3 0  9993";
const REF_LINE2 = "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49512571429723";

// A distinct TLE so a test can prove it came from the wheretheiss.at fallback.
const FALLBACK_LINE1 = "1 25544U 98067A   26100.00000000  .00000000  00000+0  00000+0 0  9997";
const FALLBACK_LINE2 = "2 25544  52.0000 100.0000 0001000  90.0000  90.0000 15.50000000000000";

afterEach(() => {
  resetTleCache();
  vi.unstubAllGlobals();
});

describe("getIssTle — fetch fallback chain", () => {
  // This suite exercises the live-fetch path (with a stubbed fetch), so it opts out
  // of the default offline mode with `{ offline: false }`.
  const online = { offline: false } as const;

  it("falls back to wheretheiss.at when CelesTrak fails", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("celestrak")) {
        return { ok: false, status: 403 } as Response;
      }
      return {
        ok: true,
        json: async () => ({ line1: FALLBACK_LINE1, line2: FALLBACK_LINE2 }),
      } as Response;
    });
    const tle = await getIssTle(online);
    expect(tle.inclination).toBeCloseTo(52.0, 3); // proves the fallback TLE was used
  });

  it("returns the committed snapshot when both sources fail", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const tle = await getIssTle(online);
    expect(tle.inclination).toBeCloseTo(51.6, 1);
    expect(tle.meanMotion).toBeGreaterThan(15);
  });

  it("returns the committed snapshot when CelesTrak is non-ok and the fallback is malformed", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("celestrak")) {
        return { ok: false, status: 503 } as Response;
      }
      return { ok: true, json: async () => ({ foo: "bar" }) } as Response; // missing line1/line2
    });
    const tle = await getIssTle(online);
    expect(tle.inclination).toBeCloseTo(51.6, 1);
  });

  it("offline (the default) never calls fetch — serves the committed snapshot", async () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error("should not fetch")));
    vi.stubGlobal("fetch", fetchSpy);
    const tle = await getIssTle();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(tle.inclination).toBeCloseTo(51.6, 1);
  });

  it("serves cached tle on repeated calls within TTL", async () => {
    let callCount = 0;
    vi.stubGlobal("fetch", async () => {
      callCount++;
      return {
        ok: true,
        text: async () => `ISS\n${REF_LINE1}\n${REF_LINE2}`,
      } as Response;
    });
    await getIssTle(online);
    await getIssTle(online);
    expect(callCount).toBe(1);
  });

  it("persists a fresh TLE in the store; a cold isolate reuses it without fetching", async () => {
    const kv = new Map<string, string>();
    const store = {
      get: async (key: string) => kv.get(key) ?? null,
      put: async (key: string, value: string) => void kv.set(key, value),
    };
    let callCount = 0;
    vi.stubGlobal("fetch", async () => {
      callCount++;
      return { ok: true, text: async () => `${REF_LINE1}\n${REF_LINE2}` } as Response;
    });
    await getIssTle({ ...online, store });
    expect(kv.has("iss-tle")).toBe(true);
    resetTleCache(); // simulate a new isolate: in-memory cache gone, store kept
    const tle = await getIssTle({ ...online, store });
    expect(callCount).toBe(1);
    expect(tle.inclination).toBeCloseTo(51.6416, 4);
  });

  it("a corrupt store entry is ignored, never throws", async () => {
    const store = { get: async () => "{not json", put: async () => undefined };
    const tle = await getIssTle({ store });
    expect(tle.inclination).toBeCloseTo(51.6, 1);
  });
});

describe("getIssTleWithMeta — provenance for where_is_iss", () => {
  const online = { offline: false } as const;

  it("offline without cache → committed snapshot, no fetch date", async () => {
    const meta = await getIssTleWithMeta();
    expect(meta.origin).toBe("snapshot");
    expect(meta.fetchedAt).toBeNull();
  });

  it("a CelesTrak fetch is reported as such, and survives a cold isolate via the store", async () => {
    const kv = new Map<string, string>();
    const store = {
      get: async (key: string) => kv.get(key) ?? null,
      put: async (key: string, value: string) => void kv.set(key, value),
    };
    vi.stubGlobal("fetch", async () => {
      return { ok: true, text: async () => `${REF_LINE1}\n${REF_LINE2}` } as Response;
    });
    const fresh = await getIssTleWithMeta({ ...online, store });
    expect(fresh.origin).toBe("celestrak");
    expect(fresh.fetchedAt).toBeInstanceOf(Date);
    resetTleCache();
    const cold = await getIssTleWithMeta({ store }); // offline: served from the store
    expect(cold.origin).toBe("celestrak");
    expect(cold.fetchedAt?.getTime()).toBe(fresh.fetchedAt?.getTime());
  });

  it("the wheretheiss.at fallback is reported as such", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("celestrak")) return { ok: false, status: 403 } as Response;
      return {
        ok: true,
        json: async () => ({ line1: FALLBACK_LINE1, line2: FALLBACK_LINE2 }),
      } as Response;
    });
    expect((await getIssTleWithMeta(online)).origin).toBe("wheretheiss");
  });

  it("both sources failing → snapshot provenance, also on the next call", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    expect((await getIssTleWithMeta(online)).origin).toBe("snapshot");
    expect((await getIssTleWithMeta(online)).origin).toBe("snapshot");
  });
});

describe("getIssTle — validation, timeout, sharing", () => {
  const online = { offline: false } as const;

  it("a malformed TLE answered with 200 is a failed fetch → next source, then snapshot", async () => {
    const fetchFn = vi.fn(async (url: string | URL | Request) =>
      String(url).includes("celestrak")
        ? ({
            ok: true,
            text: async () => `ISS\n${REF_LINE1.slice(0, 68)}0\n${REF_LINE2}`,
          } as Response)
        : ({
            ok: true,
            json: async () => ({ line1: "1 20580U junk", line2: "2 20580 junk" }),
          } as Response),
    );
    const meta = await getIssTleWithMeta({ ...online, fetchFn });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(meta.origin).toBe("snapshot");
  });

  it("a source that never answers is cut by the timeout", async () => {
    const fetchFn = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const meta = await getIssTleWithMeta({ ...online, fetchFn, timeoutMs: 20 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(meta.origin).toBe("snapshot");
  });

  it("concurrent requests share one network refresh", async () => {
    const fetchFn = vi.fn(
      async () => ({ ok: true, text: async () => `${REF_LINE1}\n${REF_LINE2}` }) as Response,
    );
    const [a, b] = await Promise.all([
      getIssTleWithMeta({ ...online, fetchFn }),
      getIssTleWithMeta({ ...online, fetchFn }),
    ]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(a.origin).toBe("celestrak");
    expect(b.origin).toBe("celestrak");
  });

  /** A store holding a fresh TLE, whose read resolves only when `release()` is called. */
  function slowFreshStore() {
    const entry = JSON.stringify({
      line1: FALLBACK_LINE1,
      line2: FALLBACK_LINE2,
      fetchedAt: Date.now(),
      origin: "wheretheiss",
    });
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const get = vi.fn(async () => {
      await gate;
      return entry;
    });
    return { store: { get, put: async () => undefined }, release: () => release() };
  }

  it("concurrent cold requests online all wait for the store, no network", async () => {
    const { store, release } = slowFreshStore();
    const fetchFn = vi.fn(
      async () => ({ ok: true, text: async () => `${REF_LINE1}\n${REF_LINE2}` }) as Response,
    );
    const calls = Promise.all([
      getIssTleWithMeta({ ...online, store, fetchFn }),
      getIssTleWithMeta({ ...online, store, fetchFn }),
    ]);
    release();
    const [a, b] = await calls;
    expect(fetchFn).not.toHaveBeenCalled();
    expect(a.origin).toBe("wheretheiss");
    expect(b.origin).toBe("wheretheiss");
  });

  it("concurrent cold requests offline both get the stored TLE, not the snapshot", async () => {
    const { store, release } = slowFreshStore();
    const calls = Promise.all([getIssTleWithMeta({ store }), getIssTleWithMeta({ store })]);
    release();
    const [a, b] = await calls;
    expect(a.origin).toBe("wheretheiss");
    expect(b.origin).toBe("wheretheiss");
  });

  // Workers drops the I/O of a cancelled request: its promises never settle.
  it("a store read that never ends does not block the next requests", async () => {
    const { store, release } = slowFreshStore();
    void getIssTleWithMeta({ store: { ...store, get: () => new Promise(() => undefined) } });
    release();
    expect((await getIssTleWithMeta({ store })).origin).toBe("wheretheiss");
  });

  it("a refresh that never ends is given up, then retried", async () => {
    vi.useFakeTimers();
    try {
      const fetchFn = vi.fn(
        async () => ({ ok: true, text: async () => `${REF_LINE1}\n${REF_LINE2}` }) as Response,
      );
      void getIssTleWithMeta({ ...online, fetchFn: () => new Promise(() => undefined) });
      const waiting = getIssTleWithMeta({ ...online, fetchFn });
      await vi.advanceTimersByTimeAsync(11_000);
      expect((await waiting).origin).toBe("snapshot");
      expect(fetchFn).not.toHaveBeenCalled();
      expect((await getIssTleWithMeta({ ...online, fetchFn })).origin).toBe("celestrak");
    } finally {
      vi.useRealTimers();
    }
  });

  it("a stale memory cache rereads the store before the network (another isolate refreshed it)", async () => {
    vi.useFakeTimers();
    try {
      const kv = new Map<string, string>();
      const store = {
        get: async (key: string) => kv.get(key) ?? null,
        put: async (key: string, value: string) => void kv.set(key, value),
      };
      const fetchFn = vi.fn(
        async () => ({ ok: true, text: async () => `${REF_LINE1}\n${REF_LINE2}` }) as Response,
      );
      await getIssTleWithMeta({ ...online, store, fetchFn });
      vi.setSystemTime(Date.now() + 25 * 3_600_000); // memory cache now stale
      const refreshedAt = Date.now();
      kv.set(
        "iss-tle",
        JSON.stringify({
          line1: FALLBACK_LINE1,
          line2: FALLBACK_LINE2,
          fetchedAt: refreshedAt,
          origin: "wheretheiss",
        }),
      );
      const meta = await getIssTleWithMeta({ ...online, store, fetchFn });
      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(meta.origin).toBe("wheretheiss");
      expect(meta.fetchedAt?.getTime()).toBe(refreshedAt);
    } finally {
      vi.useRealTimers();
    }
  });
});
