// Runtime checks of the tool results the widgets receive from the host (untrusted JSON), so
// the parsers return typed values without casts.

/** A plain object (not null, not an array). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The JSON types a field may have; `?null` adds null. */
type FieldType = "string" | "number" | "boolean" | "string?null" | "number?null";

/** True when every field of `spec` is present in `record` with its type. */
export function hasFields(
  record: Record<string, unknown>,
  spec: Record<string, FieldType>,
): boolean {
  return Object.entries(spec).every(([key, type]) => {
    const value = record[key];
    if (type.endsWith("?null") && value === null) return true;
    return typeof value === type.replace("?null", "");
  });
}
