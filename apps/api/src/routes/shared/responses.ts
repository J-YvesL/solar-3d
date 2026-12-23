import { errorResponseSchema } from "@solar/types/dto";

const errorContent = { "application/json": { schema: errorResponseSchema } };

/** The error responses the routes declare in the OpenAPI document. */
export const badRequestResponse = { description: "Invalid query parameter", content: errorContent };
export const tooManyRequestsResponse = {
  description: "Request budget spent: retry after `Retry-After` seconds",
  headers: {
    "Retry-After": {
      description: "Seconds to wait before the next request",
      schema: { type: "integer" as const },
    },
  },
  content: errorContent,
};
