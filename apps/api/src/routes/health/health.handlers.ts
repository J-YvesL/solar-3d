import type { RouteHandler } from "@hono/zod-openapi";
import type { AppEnv } from "#src/types/env";
import type { getHealth } from "./health.routes";

export const getHealthHandler: RouteHandler<typeof getHealth, AppEnv> = (c) =>
  c.json({ status: "ok" as const }, 200);
