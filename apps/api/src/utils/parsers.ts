import type { Locale } from "@solar/contracts";
import { DEFAULT_LOCALE, isLocale } from "@solar/body-card";
import { InvalidParamError } from "./errors";

/** The requested date, now when absent or empty. Throws `InvalidParamError` when invalid. */
export function parseDate(value: string | undefined): Date {
  if (value === undefined || value === "") return new Date();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new InvalidParamError("Invalid date");
  return date;
}

/** Exact locale codes only (doc 09), English when absent or empty. Throws `InvalidParamError` when unknown. */
export function parseLang(value: string | undefined): Locale {
  if (value === undefined || value === "") return DEFAULT_LOCALE;
  if (!isLocale(value)) throw new InvalidParamError("Invalid lang");
  return value;
}
