import { OpenAPIHono } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "#src/types/env";

export type Router = OpenAPIHono<AppEnv>;

/** A router whose invalid requests throw a 400 `HTTPException`, answered by `handleError`. */
export function createRouter(): Router {
  return new OpenAPIHono<AppEnv>({
    defaultHook: (result) => {
      if (result.success) return;
      throw new HTTPException(400, { message: result.error.issues[0]?.message ?? "Bad request" });
    },
  });
}
