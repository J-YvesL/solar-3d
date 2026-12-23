import type { Router } from "#src/utils/router";
import { getBodiesHandler } from "./bodies/bodies.handlers";
import { getBodies } from "./bodies/bodies.routes";
import { getHealthHandler } from "./health/health.handlers";
import { getHealth } from "./health/health.routes";

/** Every route of the API: its description bound to its handler. */
export function registerRoutes(router: Router): void {
  router.openapi(getHealth, getHealthHandler);
  router.openapi(getBodies, getBodiesHandler);
}
