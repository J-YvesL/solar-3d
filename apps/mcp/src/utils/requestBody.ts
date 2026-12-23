import { rpcError } from "./rpcError";

/** Our tool inputs are tiny; refuse large bodies before parsing (413). */
export const MAX_REQUEST_BODY_BYTES = 64 * 1024;

function concatChunks(chunks: Uint8Array[], size: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** The whole stream, or null as soon as it exceeds the size limit (the rest is not read). */
async function readBounded(
  stream: ReadableStream<Uint8Array>,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_REQUEST_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return concatChunks(chunks, size);
}

/** A JSON-RPC batch is a JSON array. */
function isBatch(body: Uint8Array): boolean {
  return new TextDecoder().decode(body).trimStart().startsWith("[");
}

/**
 * Reads a POST body up to the size limit, then refuses JSON-RPC batches: one batch of
 * `resources/read` would multiply the response size per request while counting once in
 * the rate limit (doc 02). Returns the request to hand to the SDK, or the rejection.
 */
export async function refuseBatch(request: Request): Promise<Request | Response> {
  if (request.method !== "POST" || request.body === null) return request;
  const body = await readBounded(request.body);
  if (body === null) return rpcError(413, -32600, "Request body too large");
  if (isBatch(body)) return rpcError(400, -32600, "JSON-RPC batch requests are not supported");
  return new Request(request, { body });
}
