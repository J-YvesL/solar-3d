import { localizeBodies } from "@solar/body-card";
import { computeBodyStates } from "@solar/ephemeris";
import { getIssTle } from "@solar/worker-kit";
import type { ToolHandler } from "#src/tools/shared/types";
import { showBody } from "./showBody.mappers";
import type { showBodyInput, showBodyOutput } from "./showBody.schemas";
import { WIDGET_NOTE, panelText } from "./showBody.text";

export const showBodyHandler: ToolHandler<typeof showBodyInput, typeof showBodyOutput> = async (
  { bodyId, lang, date },
  { tleSource, assetBaseUrl },
) => {
  const at = date === undefined ? new Date() : new Date(date);
  const bodies = localizeBodies(computeBodyStates(at, await getIssTle(tleSource)), lang);
  const out = showBody(bodies, bodyId, lang, at, assetBaseUrl);
  return {
    content: [
      { type: "text", text: panelText(out.panel) },
      { type: "text", text: WIDGET_NOTE },
    ],
    // The shared result type must fit the output schema (checked here at compile time);
    // spreading the DTO gives it the index signature of the schema's loose object.
    structuredContent: { ...out, body: { ...out.body } },
  };
};
