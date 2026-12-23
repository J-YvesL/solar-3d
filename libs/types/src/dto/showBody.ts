import { z } from "zod";
import type { Locale } from "../models/locale";
import type { PanelContent } from "../models/panel";
import type { BodyDto } from "./bodies";

// Every `Locale`, checked by the compiler: the list itself belongs to @solar/body-card, which
// this lib cannot depend on.
const locales = {
  en: "en",
  fr: "fr",
  es: "es",
  it: "it",
  de: "de",
} as const satisfies { [L in Locale]: L };

const factSchema = z.object({ key: z.string(), label: z.string(), value: z.string() });
const sunOrbitSchema = z.object({ orbitalAngleDeg: z.number(), inclinationDeg: z.number() });
const namedBodySchema = z.object({ id: z.string(), name: z.string() });

export const showBodyResultSchema = z.object({
  epochIso: z.string().describe("Instant of the orbital state (UTC)."),
  lang: z.enum(locales),
  // Published loose: only the fields a client is told about. The type below says the whole DTO.
  body: z
    .looseObject({
      id: z.string(),
      name: z.string(),
      type: z.string(),
      parentId: z.string().nullable(),
    })
    .describe("The body as served by /api/bodies (BodyDto), texts in `lang`."),
  parent: namedBodySchema.nullable(),
  moons: z.array(namedBodySchema).describe("Moons of the body, nearest first (type moon only)."),
  // Also the source of the text fallback of the tool.
  panel: z
    .object({
      name: z.string(),
      typeLabel: z.string(),
      color: z.string(),
      description: z.string(),
      facts: z.array(factSchema),
      funFact: z.string(),
      showLocalTime: z.boolean(),
    })
    .describe("The info-card content, identical to the solar-3d site's panel."),
  sunOrbit: sunOrbitSchema
    .nullable()
    .describe(
      "Orbit around the Sun of the body, or of its parent planet for a moon or the ISS " +
        "(null for the Sun): the widget's lighting direction.",
    ),
  assetBaseUrl: z.string().describe("Origin of the textures and 3D model the widget loads."),
});

/** A body named in a show_body result (parent or moon), name in the result's language. */
export type NamedBody = z.infer<typeof namedBodySchema>;

/** Where a body sits on its orbit around the Sun, the angles of `BodyDto`. */
export type SunOrbit = z.infer<typeof sunOrbitSchema>;

/**
 * The `structuredContent` of the MCP tool `show_body`: produced by the MCP tool (apps/mcp),
 * rendered by the widget. Texts are in `lang`.
 *
 * `body` and `panel` are stricter here than in the schema: the published JSON Schema stays
 * loose (four fields of the body, any string as a fact key), while the producer must give,
 * and the widget can read, the full `BodyDto` and `PanelContent`.
 */
export type ShowBodyResult = Omit<z.infer<typeof showBodyResultSchema>, "body" | "panel"> & {
  body: BodyDto;
  panel: PanelContent;
};
