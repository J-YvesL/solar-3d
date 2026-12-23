import { z } from "zod";

export const whereIsIssInput = z.object({
  date: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("ISO 8601 instant (e.g. 2026-11-19T21:00:00Z). Omit for the current position."),
});
