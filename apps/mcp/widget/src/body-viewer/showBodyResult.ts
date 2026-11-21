import type {
  BodyDto,
  BodyType,
  Fact,
  NamedBody,
  PanelContent,
  ShowBodyResult,
  SunOrbit,
} from "@solar/contracts";
import { isLocale } from "@solar/body-card";
import { hasFields, isRecord } from "../shared/guards";

const BODY_TYPES: readonly string[] = [
  "star",
  "planet",
  "dwarfPlanet",
  "moon",
  "satellite",
] satisfies BodyType[];

function isBodyDto(value: unknown): value is BodyDto {
  return (
    isRecord(value) &&
    typeof value["type"] === "string" &&
    BODY_TYPES.includes(value["type"]) &&
    hasFields(value, {
      id: "string",
      name: "string",
      parentId: "string?null",
      radiusKm: "number",
      rotationPeriodHours: "number",
      axialTiltDeg: "number",
      poleEclipticLonDeg: "number",
      color: "string",
      semiMajorAxisKm: "number?null",
      eccentricity: "number?null",
      inclinationDeg: "number?null",
      nodeLonDeg: "number?null",
      orbitalPeriodDays: "number?null",
      orbitalAngleDeg: "number?null",
      rotationAngleDeg: "number",
    }) &&
    isRecord(value["info"]) &&
    hasFields(value["info"], { description: "string", composition: "string", funFact: "string" })
  );
}

function isFact(value: unknown): value is Fact {
  return isRecord(value) && hasFields(value, { key: "string", label: "string", value: "string" });
}

function isPanelContent(value: unknown): value is PanelContent {
  return (
    isRecord(value) &&
    hasFields(value, {
      name: "string",
      typeLabel: "string",
      color: "string",
      description: "string",
      funFact: "string",
      showLocalTime: "boolean",
    }) &&
    Array.isArray(value["facts"]) &&
    value["facts"].every(isFact)
  );
}

function isNamed(value: unknown): value is NamedBody {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

function isSunOrbit(value: unknown): value is SunOrbit {
  return (
    isRecord(value) &&
    typeof value.orbitalAngleDeg === "number" &&
    typeof value.inclinationDeg === "number"
  );
}

/**
 * Reads the `show_body` structuredContent, or returns null when it is missing or malformed
 * (another tool's result, an error result).
 */
export function parseShowBodyResult(structuredContent: unknown): ShowBodyResult | null {
  if (!isRecord(structuredContent)) return null;
  const { epochIso, lang, body, parent, moons, panel, sunOrbit, assetBaseUrl } = structuredContent;
  if (typeof epochIso !== "string" || typeof lang !== "string" || !isLocale(lang)) return null;
  if (!isBodyDto(body)) return null;
  if (parent !== null && !isNamed(parent)) return null;
  if (!Array.isArray(moons) || !moons.every(isNamed)) return null;
  if (!isPanelContent(panel)) return null;
  if (typeof assetBaseUrl !== "string") return null;
  if (sunOrbit !== null && !isSunOrbit(sunOrbit)) return null;
  return {
    epochIso,
    lang,
    body,
    parent,
    moons,
    panel,
    sunOrbit,
    assetBaseUrl,
  };
}
