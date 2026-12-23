import { createRoute, z } from "@hono/zod-openapi";
import { tooManyRequestsResponse } from "#src/routes/shared/responses";

export const getHealth = createRoute({
  method: "get",
  operationId: "getHealth",
  path: "/api/health",
  summary: "Tells that the API is up",
  responses: {
    200: {
      description: "The API is up",
      content: { "application/json": { schema: z.object({ status: z.literal("ok") }) } },
    },
    429: tooManyRequestsResponse,
  },
});
