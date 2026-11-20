import type { BodyDto, NamedBody, ShowBodyResult } from "@solar/shared";
import { isLocale, type PanelContent } from "@solar/shared/text";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNamed(value: unknown): value is NamedBody {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

/**
 * Reads the `show_body` structuredContent, or returns null when it is missing or malformed
 * (another tool's result, an error result). Only what the widget relies on is checked; the
 * body and panel are trusted as shaped by the server's output schema.
 */
export function parseShowBodyResult(structuredContent: unknown): ShowBodyResult | null {
  if (!isRecord(structuredContent)) return null;
  const { epochIso, lang, body, parent, moons, panel } = structuredContent;
  if (typeof epochIso !== "string" || typeof lang !== "string" || !isLocale(lang)) return null;
  if (!isRecord(body) || !isNamed(body) || typeof body["type"] !== "string") return null;
  if (parent !== null && !isNamed(parent)) return null;
  if (!Array.isArray(moons) || !moons.every(isNamed)) return null;
  if (!isRecord(panel)) return null;
  return {
    epochIso,
    lang,
    body: body as unknown as BodyDto,
    parent,
    moons,
    panel: panel as unknown as PanelContent,
  };
}
