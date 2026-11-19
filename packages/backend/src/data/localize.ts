import type { BodyDto, BodyInfo } from "@solar/shared";
import type { Locale } from "@solar/shared/text";
import { localizedBodies as fr } from "./localized/fr";
import { localizedBodies as es } from "./localized/es";
import { localizedBodies as it } from "./localized/it";
import { localizedBodies as de } from "./localized/de";

type LocalizedTable = Record<string, { name: string; info: BodyInfo }>;

/** Translated names and info texts; English lives in the base tables (doc 09). */
const LOCALIZED: Record<Exclude<Locale, "en">, LocalizedTable> = { fr, es, it, de };

/**
 * Replaces each body's name and info texts with the given locale's translation, used by
 * `/api/bodies` and the MCP tools alike. English returns the bodies unchanged; a body missing
 * from a translation table keeps its English texts.
 */
export function localizeBodies(bodies: BodyDto[], locale: Locale): BodyDto[] {
  if (locale === "en") return bodies;
  const table = LOCALIZED[locale];
  return bodies.map((body) => {
    const loc = table[body.id];
    return loc ? { ...body, name: loc.name, info: loc.info } : body;
  });
}
