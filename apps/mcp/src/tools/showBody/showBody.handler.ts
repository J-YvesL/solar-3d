import { localizeBodies } from "@solar/body-card";
import { computeBodyStates } from "@solar/ephemeris";
import { getIssTle } from "@solar/worker-kit";
import type { showBodyResultSchema } from "@solar/types/dto";
import type { ToolHandler } from "#src/tools/shared/types";
import { showBody } from "./showBody.mappers";
import type { showBodyInput } from "./showBody.schemas";
import { WIDGET_NOTE, panelText } from "./showBody.text";

export const showBodyHandler: ToolHandler<
  typeof showBodyInput,
  typeof showBodyResultSchema
> = async ({ bodyId, lang, date }, { tleSource, assetBaseUrl }) => {
  const at = date === undefined ? new Date() : new Date(date);
  const bodies = localizeBodies(computeBodyStates(at, await getIssTle(tleSource)), lang);
  const out = showBody(bodies, bodyId, lang, at, assetBaseUrl);
  return {
    content: [
      { type: "text", text: panelText(out.panel) },
      { type: "text", text: WIDGET_NOTE },
    ],
    // The shared result type must fit the output schema (checked here at compile time).
    structuredContent: out,
  };
};
