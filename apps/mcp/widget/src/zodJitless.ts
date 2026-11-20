import { z } from "zod";

// The host runs the view under a CSP without 'unsafe-eval'. ext-apps turns zod's JIT off
// in the App constructor, but zod probes `new Function` on the first schema parse, which
// can come earlier and is reported as a CSP violation. Imported first by main.tsx.
z.config({ jitless: true });
