import { createApp } from "./app";

// Cloudflare Worker entry (wrangler.jsonc `main`). Static assets — the built
// frontend — are served by the platform; only /api/* and /mcp reach this app.
export default createApp();
