import { describe, expect, it } from "vitest";
import { sseToJson } from "./sseToJson";

const sse = (text: string) =>
  new Response(text, {
    status: 201,
    headers: { "content-type": "text/event-stream", "x-kept": "yes" },
  });

describe("sseToJson", () => {
  it("passes a multi-message stream through unchanged", async () => {
    const text = 'event: message\ndata: {"id":1}\n\nevent: message\ndata: {"id":2}\n\n';
    const res = await sseToJson(sse(text));
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    expect(await res.text()).toBe(text);
  });

  it("joins the data lines of a CRLF event and leaves out events without data", async () => {
    const res = await sseToJson(
      sse(': ping\r\n\r\nevent: message\r\ndata: {"id":\r\ndata: 1}\r\n\r\n'),
    );
    expect(res.status).toBe(201);
    expect(res.headers.get("x-kept")).toBe("yes");
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.text()).toBe('{"id":\n1}');
  });

  it("returns a response that is not a stream as is", async () => {
    const response = new Response("{}", { headers: { "content-type": "application/json" } });
    expect(await sseToJson(response)).toBe(response);
  });
});
