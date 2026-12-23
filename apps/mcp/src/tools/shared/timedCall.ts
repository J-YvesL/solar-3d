import type { ToolContext } from "./types";

/** Runs a tool call and records its duration; a failing call records nothing. */
export async function timedCall<T>(
  tool: string,
  { onCall }: ToolContext,
  call: () => Promise<T>,
): Promise<T> {
  const start = Date.now();
  const result = await call();
  onCall(tool, Date.now() - start);
  return result;
}
