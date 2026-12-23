import { z } from "zod";

/** The body of every error response (400, 404, 429, 500). */
export const errorResponseSchema = z.object({ error: z.string() }).meta({ id: "ErrorResponse" });

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
