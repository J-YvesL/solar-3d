import { Hono, type MiddlewareHandler } from "hono";
import { RETRY_AFTER_SECONDS, requestLogger, withinRateLimit } from "@solar/worker-kit";
import type { AppEnv } from "./types/env";
import { bodiesRoute } from "./routes/bodies";

/** 429 once the client's /api budget is spent (`API_RATE_LIMITER`, doc 02). */
const apiRateLimit: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (await withinRateLimit(c.env?.API_RATE_LIMITER, c.req.raw)) return next();
  c.header("retry-after", String(RETRY_AFTER_SECONDS));
  return c.json({ error: "Rate limit exceeded" }, 429);
};

/** The API Worker: /api/*; the site's static assets are served by Workers before it (doc 01). */
export function createApp() {
  const app = new Hono<AppEnv>();
  app.use("/api/*", requestLogger);
  app.use("/api/*", apiRateLimit);

  app.get("/api/health", (c) => c.json({ status: "ok" }));

  app.route("/api/bodies", bodiesRoute);

  return app;
}
