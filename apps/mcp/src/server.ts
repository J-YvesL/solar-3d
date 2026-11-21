import { McpServer, type McpRequestContext } from "@modelcontextprotocol/server";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/server/validators/cf-worker";
import { createLogger, tleSourceFor } from "@solar/worker-kit";
import pkg from "../package.json";
import { PUBLIC_HOSTNAME, type Bindings } from "./env";
import { registerShowBody } from "./tools/showBody";
import { registerWhereIsIss } from "./tools/whereIsIss";
import { registerBodyViewer } from "./resource/bodyViewer";
import { registerIssMap } from "./resource/issMap";

const logger = createLogger("mcp");

/** Tools, discovery and the widget change only with a deploy: let clients cache them for an hour. */
const STABLE = { ttlMs: 3_600_000, cacheScope: "public" } as const;

const INSTRUCTIONS =
  "solar-3d computes real positions in the solar system. Use show_body to describe the Sun, a " +
  "planet, Pluto, one of their moons or the ISS (the same info card as the solar-3d site). Use " +
  "where_is_iss to find where the International Space Station is above Earth, then name the " +
  "country, region or ocean it is over.";

/** Production origin, used only if a request carries no URL (never over HTTP). */
const PUBLIC_ORIGIN = `https://${PUBLIC_HOSTNAME}`;

/** Origin of the /mcp request: https://solar.jynfra.com in production, localhost in dev. */
function requestOrigin(ctx: McpRequestContext): string {
  const url = ctx.requestInfo?.url;
  return url === undefined ? PUBLIC_ORIGIN : new URL(url).origin;
}

/**
 * Builds one MCP server instance. `createMcpHandler` calls this per HTTP request
 * (stateless), for both the 2026-07-28 era and the 2025-era fallback.
 */
export function createSolarMcpServer(env: Bindings | undefined, ctx: McpRequestContext): McpServer {
  const server = new McpServer(
    { name: "solar-3d", title: "Solar System 3D", version: pkg.version },
    {
      instructions: INSTRUCTIONS,
      // @cfworker/json-schema works on Workers (no `new Function`) and on Node alike.
      jsonSchemaValidator: new CfWorkerJsonSchemaValidator(),
      cacheHints: {
        "tools/list": STABLE,
        "server/discover": STABLE,
        "resources/list": STABLE,
        "resources/read": STABLE,
      },
    },
  );

  const protocol = ctx.requestInfo?.headers.get("mcp-protocol-version") ?? "none";
  const onCall = (tool: string, ms: number): void =>
    logger.info(`tool ${tool} (${ms}ms) era=${ctx.era} protocol=${protocol}`);

  // The widgets' assets come from the origin that serves /mcp: its origin (the Host was
  // validated before the handler) is the asset base and the widgets' only CSP origin.
  const origin = requestOrigin(ctx);
  const tleSource = tleSourceFor(env);
  registerShowBody(server, tleSource, origin, onCall);
  registerWhereIsIss(server, tleSource, origin, onCall);
  registerBodyViewer(server, origin);
  registerIssMap(server, origin);
  return server;
}
