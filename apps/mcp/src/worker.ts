import { createApp } from "./app";

// Cloudflare Worker entry (wrangler.jsonc `main`), routed on solar.jynfra.com/mcp*, ahead of
// the API Worker's custom domain (doc 01).
export default createApp();
