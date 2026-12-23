// Writes the document served by `GET /api/openapi.json` to `apps/api/openapi.json`.
//
// Usage: pnpm --filter @solar/api generate:openapi
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "../src/app";

const OUTPUT = fileURLToPath(new URL("../openapi.json", import.meta.url));

async function main() {
  const res = await createApp().request("/api/openapi.json");
  if (!res.ok) throw new Error(`generate-openapi: ${res.status} ${await res.text()}`);

  writeFileSync(OUTPUT, `${JSON.stringify(await res.json(), null, 2)}\n`);
  console.log("generate-openapi: apps/api/openapi.json written");
}

void main();
