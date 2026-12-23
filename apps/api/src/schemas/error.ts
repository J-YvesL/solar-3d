import { z } from "zod";

/** The body of every error response (400, 429). */
export const errorResponseSchema = z.object({ error: z.string() });

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
