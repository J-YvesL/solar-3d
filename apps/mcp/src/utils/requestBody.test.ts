import { describe, expect, it } from "vitest";
import { MAX_REQUEST_BODY_BYTES, refuseBatch } from "./requestBody";

const URL = "http://localhost/mcp";
const post = (body: string) =>
  new Request(URL, { method: "POST", headers: { "x-kept": "yes" }, body });

describe("refuseBatch", () => {
  it("passes a body of exactly the limit and refuses one byte more", async () => {
    const atLimit = await refuseBatch(post("x".repeat(MAX_REQUEST_BODY_BYTES)));
    expect(atLimit).toBeInstanceOf(Request);
    const over = await refuseBatch(post("x".repeat(MAX_REQUEST_BODY_BYTES + 1)));
    expect(over instanceof Response && over.status).toBe(413);
  });

  it("hands on a request that still has its method, headers and body", async () => {
    const handed = await refuseBatch(post('{"method":"ping"}'));
    if (handed instanceof Response) throw new Error(`refused: ${handed.status}`);
    expect(handed.method).toBe("POST");
    expect(handed.headers.get("x-kept")).toBe("yes");
    expect(await handed.text()).toBe('{"method":"ping"}');
  });

  it("stops reading a streamed body once it is over the limit", async () => {
    let cancelled = false;
    // Endless: only a bounded read ever answers.
    const body = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.enqueue(new Uint8Array(1024)),
      cancel: () => {
        cancelled = true;
      },
    });
    const init = { method: "POST", body, duplex: "half" };
    const res = await refuseBatch(new Request(URL, init));
    expect(res instanceof Response && res.status).toBe(413);
    expect(cancelled).toBe(true);
  });

  it("passes a request that is not a POST, or has no body, untouched", async () => {
    for (const request of [new Request(URL), new Request(URL, { method: "POST" })]) {
      expect(await refuseBatch(request)).toBe(request);
    }
  });
});
