import { Hono } from "hono";
import { requestLogger } from "@solar/worker-kit";
import type { AppEnv } from "./types/env";
import { serveMcp } from "./server/serveMcp";

/** The MCP Worker: /mcp (Streamable HTTP, stateless) — tools for AI agents (doc 02). */
export function createApp() {
  const app = new Hono<AppEnv>();
  app.use("/mcp", requestLogger);
  app.all("/mcp", (c) => serveMcp(c.req.raw, c.env));
  return app;
}
