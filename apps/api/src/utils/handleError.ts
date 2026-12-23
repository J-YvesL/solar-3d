import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ErrorResponse } from "@solar/types";
import { createLogger } from "@solar/worker-kit";

const logger = createLogger("api");

/** Every error of the API ends here: an `HTTPException` with its own status, anything else is a 500. */
export function handleError(error: Error, c: Context): Response {
  if (error instanceof HTTPException) {
    const body: ErrorResponse = { error: error.message };
    return c.json(body, error.status);
  }
  logger.error(error.stack ?? error.message);
  const body: ErrorResponse = { error: "Internal server error" };
  return c.json(body, 500);
}

/** An unknown URL answers like every other error. */
export function handleNotFound(c: Context): Response {
  const body: ErrorResponse = { error: "Not found" };
  return c.json(body, 404);
}
