import type { MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { RETRY_AFTER_SECONDS, requestLogger, withinRateLimit } from "@solar/worker-kit";
import pkg from "../package.json";
import type { AppEnv } from "./types/env";
import { registerRoutes } from "./routes";
import { handleError, handleNotFound } from "./utils/handleError";
import { createRouter } from "./utils/router";

/** 429 once the client's /api budget is spent (`API_RATE_LIMITER`, doc 02). */
const apiRateLimit: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (await withinRateLimit(c.env?.API_RATE_LIMITER, c.req.raw)) return next();
  c.header("retry-after", String(RETRY_AFTER_SECONDS));
  throw new HTTPException(429, { message: "Rate limit exceeded" });
};

/** The OpenAPI document only changes with a deployment: a successful one may be reused for 1 h. */
const openApiCache: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  if (c.res.ok) c.header("Cache-Control", "max-age=3600");
};

/** The API Worker: /api/*; the site's static assets are served by Workers before it (doc 01). */
export function createApp() {
  const app = createRouter();
  app.onError(handleError);
  app.notFound(handleNotFound);
  app.use("/api/*", requestLogger);
  app.use("/api/*", apiRateLimit);
  app.use("/api/openapi.json", openApiCache);

  registerRoutes(app);
  app.doc31("/api/openapi.json", {
    openapi: "3.1.0",
    info: { title: "solar-3d API", version: pkg.version },
  });

  return app;
}
