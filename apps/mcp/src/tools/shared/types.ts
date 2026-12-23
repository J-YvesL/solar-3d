import type { CallToolResult } from "@modelcontextprotocol/server";
import type { TleSource } from "@solar/worker-kit";
import type { z } from "zod";

/** What the tools need from the request the server was built for. */
export interface ToolContext {
  /** Where the ISS TLE may come from. */
  tleSource: TleSource;
  /** Origin the widgets load their textures, models and map from. */
  assetBaseUrl: string;
  /** Records a call that succeeded. */
  onCall: (tool: string, ms: number) => void;
}

/** A tool's handler, typed by its schemas: the structured content must fit the output one. */
export type ToolHandler<Input extends z.ZodType, Output extends z.ZodType> = (
  args: z.output<Input>,
  context: ToolContext,
) => Promise<CallToolResult & { structuredContent: z.output<Output> }>;
