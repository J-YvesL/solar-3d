/** The data of each event of an SSE stream, events without data left out. */
function sseMessages(text: string): string[] {
  return text
    .split(/\r?\n\r?\n/)
    .map((event) =>
      event
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n"),
    )
    .filter((data) => data !== "");
}

/**
 * The 2025-era fallback answers every POST over SSE, which Cloudflare does not compress:
 * ~1 MB for the body viewer's `resources/read`, against ~270 KB compressed as JSON. A
 * stateless POST carries exactly one message (our tools send no progress or log
 * notification), so a single-message stream is answered as JSON instead — a response type
 * the client accepts (`Accept: application/json, text/event-stream`). Anything else is
 * passed through.
 */
export async function sseToJson(response: Response): Promise<Response> {
  if (!(response.headers.get("content-type") ?? "").startsWith("text/event-stream")) {
    return response;
  }
  const text = await response.text();
  const messages = sseMessages(text);
  const headers = new Headers(response.headers);
  const [message] = messages;
  if (messages.length !== 1 || message === undefined) {
    return new Response(text, { status: response.status, headers });
  }
  headers.set("content-type", "application/json");
  headers.set("cache-control", "no-cache"); // the SSE one adds no-transform: no compression
  return new Response(message, { status: response.status, headers });
}
