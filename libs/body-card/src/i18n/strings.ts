import type { Locale } from "@solar/types";
import { en } from "./dictionaries/en";
import { fr } from "./dictionaries/fr";
import { es } from "./dictionaries/es";
import { it } from "./dictionaries/it";
import { de } from "./dictionaries/de";
import type { Dict, UiKey } from "./dictionaries/types";

const dicts: Record<Locale, Dict> = { en, fr, es, it, de };

/** Returns the localized string for `key`, replacing `{placeholder}` tokens from `params`. */
export function t(locale: Locale, key: UiKey, params?: Record<string, string>): string {
  let s = dicts[locale][key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      s = s.replace(`{${k}}`, v);
    }
  }
  return s;
}
