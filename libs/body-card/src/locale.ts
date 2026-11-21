import type { Locale } from "@solar/contracts";

export const SUPPORTED_LOCALES = [
  "en",
  "fr",
  "es",
  "it",
  "de",
] as const satisfies readonly Locale[];
export const DEFAULT_LOCALE: Locale = "en";

/** True when `value` is exactly one of the supported locale codes (no region suffix). */
export function isLocale(value: string): value is Locale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/** Pure: takes the navigator.language string (or undefined) and returns a supported locale. */
export function resolveLocale(navigatorLanguage: string | undefined): Locale {
  if (!navigatorLanguage) return DEFAULT_LOCALE;
  const primary = (navigatorLanguage.split("-")[0] ?? "").toLowerCase();
  return (SUPPORTED_LOCALES as readonly string[]).includes(primary)
    ? (primary as Locale)
    : DEFAULT_LOCALE;
}
