import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { BodyDto, ShowBodyResult, SunOrbit } from "@solar/shared";
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  buildPanelContent,
  panelContextFor,
  type Locale,
  type PanelContent,
} from "@solar/shared/text";
import { BODIES } from "../../data/bodies";
import { localizeBodies } from "../../data/localize";
import { computeBodyStates } from "../../ephemeris/state";
import type { TleSource } from "../../ephemeris/tle";
import { BODY_VIEWER_URI } from "../widget/bodyViewer";

export const SHOW_BODY = "show_body";

/** Body ids straight from the data table, so the enum follows the bodies the API serves. */
const BODY_IDS = BODIES.map((b) => b.id) as [string, ...string[]];
const LOCALES = SUPPORTED_LOCALES as unknown as [Locale, ...Locale[]];

export const showBodyInput = z.object({
  bodyId: z
    .enum(BODY_IDS)
    .describe(
      "Body id, lowercase English: sun, the planets (mercury … neptune), pluto, their moons " +
        "(e.g. moon, titan, europa, charon) or iss. Map the user's wording to this id " +
        "(« Saturne » → saturn, « la Lune » → moon).",
    ),
  lang: z
    .enum(LOCALES)
    .default(DEFAULT_LOCALE)
    .describe("Language of the texts: the language of the conversation if supported, else en."),
  date: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("ISO 8601 instant for the orbital state (e.g. 2026-11-19T21:00:00Z). Omit for now."),
});

const fact = z.object({ key: z.string(), label: z.string(), value: z.string() });
const sunOrbit = z.object({ orbitalAngleDeg: z.number(), inclinationDeg: z.number() });
const namedBody = z.object({ id: z.string(), name: z.string() });

export const showBodyOutput = z.object({
  epochIso: z.string().describe("Instant of the orbital state (UTC)."),
  lang: z.enum(LOCALES),
  body: z
    .looseObject({ id: z.string(), name: z.string(), type: z.string(), parentId: z.string().nullable() })
    .describe("The body as served by /api/bodies (BodyDto), texts in `lang`."),
  parent: namedBody.nullable(),
  moons: z.array(namedBody).describe("Moons of the body, nearest first (type moon only)."),
  panel: z
    .object({
      name: z.string(),
      typeLabel: z.string(),
      color: z.string(),
      description: z.string(),
      facts: z.array(fact),
      funFact: z.string(),
      showLocalTime: z.boolean(),
    })
    .describe("The info-card content, identical to the solar-3d site's panel."),
  sunOrbit: sunOrbit
    .nullable()
    .describe(
      "Orbit around the Sun of the body, or of its parent planet for a moon or the ISS " +
        "(null for the Sun): the widget's lighting direction.",
    ),
  assetBaseUrl: z.string().describe("Origin of the textures and 3D model the widget loads."),
});

export type ShowBodyOutput = z.infer<typeof showBodyOutput>;

/**
 * The tool result for one body among all localized bodies — pure, for tests. Typed with
 * the shared `ShowBodyResult` that the widget renders; the registration checks it also
 * satisfies the output schema above.
 */
export function showBody(
  bodies: readonly BodyDto[],
  bodyId: string,
  lang: Locale,
  date: Date,
  assetBaseUrl: string,
): ShowBodyResult {
  const body = bodies.find((b) => b.id === bodyId);
  if (body === undefined) throw new Error(`Unknown body: ${bodyId}`);
  const context = panelContextFor(body, bodies);
  const parent = bodies.find((b) => b.id === body.parentId);
  const moons = bodies
    .filter((b) => b.parentId === body.id && b.type === "moon")
    .sort((a, b) => (a.semiMajorAxisKm ?? 0) - (b.semiMajorAxisKm ?? 0));
  return {
    epochIso: date.toISOString(),
    lang,
    body: { ...body },
    parent: parent ? { id: parent.id, name: parent.name } : null,
    moons: context.moonNames.length > 0 ? moons.map((m) => ({ id: m.id, name: m.name })) : [],
    panel: buildPanelContent(body, context, lang),
    sunOrbit: sunOrbitOf(body, bodies),
    assetBaseUrl,
  };
}

/** The body's own orbit around the Sun, or its parent planet's for a moon or satellite. */
function sunOrbitOf(body: BodyDto, bodies: readonly BodyDto[]): SunOrbit | null {
  const around =
    body.type === "moon" || body.type === "satellite"
      ? bodies.find((b) => b.id === body.parentId)
      : body;
  if (around === undefined || around.orbitalAngleDeg === null) return null;
  return { orbitalAngleDeg: around.orbitalAngleDeg, inclinationDeg: around.inclinationDeg ?? 0 };
}

/** The info card as plain text: the same name, type, description, facts and fun fact as the site. */
export function panelText(
  panel: Pick<PanelContent, "name" | "typeLabel" | "description" | "funFact"> & {
    facts: readonly { label: string; value: string }[];
  },
): string {
  return [
    `${panel.name} — ${panel.typeLabel}`,
    panel.description,
    ...panel.facts.map((f) => `${f.label}: ${f.value}`),
    panel.funFact,
  ].join("\n");
}

/**
 * Second text block of the result, for the model: hosts with MCP Apps show the card in the
 * widget, so repeating it in the reply is noise; hosts without show nothing but the text.
 */
export const WIDGET_NOTE =
  "Note for the assistant: hosts that support MCP Apps show this card to the user in the " +
  "solar-3d widget (3D view and info card). If the widget is displayed, do not repeat the " +
  "card: answer the user's actual question, or add one short sentence. If it is not " +
  "displayed, present the card's information to the user.";

/**
 * Registers `show_body` on a server; `tleSource` says where the ISS TLE may come from,
 * `assetBaseUrl` where the widget loads the textures and the ISS model from.
 */
export function registerShowBody(
  server: McpServer,
  tleSource: TleSource,
  assetBaseUrl: string,
  onCall: (tool: string, ms: number) => void,
): void {
  // registerAppTool links the tool to its widget (_meta.ui.resourceUri, plus the legacy
  // "ui/resourceUri" key); hosts without MCP Apps ignore it and use the text content.
  registerAppTool(
    server,
    SHOW_BODY,
    {
      title: "Show a solar system body",
      description:
        "Shows the info card of a body of the solar system — the Sun, a planet, Pluto, one of " +
        "their main moons, or the ISS — as on the solar-3d site: description, composition, " +
        "radius, orbital period, day length, distance, moons and a fun fact, in the requested " +
        "language. Use it whenever the user asks about one of these bodies, then answer from " +
        "the card. The values are those of the site. Hosts that support MCP Apps display the " +
        "card with a 3D view of the body in a widget, where the user can also open its moons: " +
        "then do not repeat the card in the reply.",
      inputSchema: showBodyInput,
      outputSchema: showBodyOutput,
      annotations: { readOnlyHint: true, openWorldHint: false, idempotentHint: true },
      _meta: { ui: { resourceUri: BODY_VIEWER_URI } },
    },
    async ({ bodyId, lang, date }) => {
      const start = Date.now();
      const at = date === undefined ? new Date() : new Date(date);
      const bodies = localizeBodies(await computeBodyStates(at, tleSource), lang);
      const out = showBody(bodies, bodyId, lang, at, assetBaseUrl);
      onCall(SHOW_BODY, Date.now() - start);
      // The shared result type must fit the output schema (checked here at compile time);
      // spreading the DTO gives it the index signature of the schema's loose object.
      const structuredContent: ShowBodyOutput = { ...out, body: { ...out.body } };
      return {
        content: [
          { type: "text", text: panelText(out.panel) },
          { type: "text", text: WIDGET_NOTE },
        ],
        structuredContent,
      };
    },
  );
}
