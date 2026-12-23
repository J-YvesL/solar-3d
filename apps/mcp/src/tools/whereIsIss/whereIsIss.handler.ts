import { getIssTleWithMeta } from "@solar/worker-kit";
import type { whereIsIssResultSchema } from "@solar/types/dto";
import type { ToolHandler } from "#src/tools/shared/types";
import { whereIsIss } from "./whereIsIss.mappers";
import type { whereIsIssInput } from "./whereIsIss.schemas";
import { whereIsIssText } from "./whereIsIss.text";

export const whereIsIssHandler: ToolHandler<
  typeof whereIsIssInput,
  typeof whereIsIssResultSchema
> = async ({ date }, { tleSource, assetBaseUrl }) => {
  const at = date === undefined ? new Date() : new Date(date);
  const out = whereIsIss(await getIssTleWithMeta(tleSource), at, date === undefined, assetBaseUrl);
  // The shared result type must fit the output schema (checked here at compile time).
  return { content: [{ type: "text", text: whereIsIssText(out) }], structuredContent: out };
};
