import { z } from "@hono/zod-openapi";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@solar/body-card";

/** The requested instant: now when absent or empty. */
const dateParam = z
  .string({ error: "Invalid date" })
  .optional()
  .transform((value, ctx) => {
    const date = value === undefined || value === "" ? new Date() : new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
    ctx.addIssue({ code: "custom", message: "Invalid date" });
    return z.NEVER;
  })
  .openapi({
    description: "Instant of the positions (ISO 8601). Default: now.",
    example: "2026-01-01T00:00:00Z",
  });

/** Exact locale codes only (doc 09): English when absent or empty. */
const langParam = z
  .enum([...SUPPORTED_LOCALES, ""], { error: "Invalid lang" })
  .optional()
  .transform((value) => value || DEFAULT_LOCALE)
  .openapi({
    enum: [...SUPPORTED_LOCALES],
    description: `Language of the names and texts. Default: ${DEFAULT_LOCALE}.`,
  });

/** Query parameters of `GET /api/bodies`. When both are invalid, the date is reported. */
export const bodiesQuerySchema = z.object({ date: dateParam, lang: langParam });
