import { createRoute } from "@hono/zod-openapi";
import { bodiesResponseSchema } from "@solar/types/dto";
import { badRequestResponse, tooManyRequestsResponse } from "#src/routes/shared/responses";
import { bodiesQuerySchema } from "./bodies.schemas";

export const getBodies = createRoute({
  method: "get",
  operationId: "getBodies",
  path: "/api/bodies",
  summary: "Every body with its position at an instant",
  request: { query: bodiesQuerySchema },
  responses: {
    200: {
      description: "The Sun, the planets, Pluto, the moons and the ISS",
      headers: {
        "Cache-Control": {
          description: "`max-age=30`: a reload within 30 s may reuse the response",
          schema: { type: "string" },
        },
      },
      content: { "application/json": { schema: bodiesResponseSchema } },
    },
    400: badRequestResponse,
    429: tooManyRequestsResponse,
  },
});
