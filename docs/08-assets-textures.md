# 08 — Texture & Model Assets

## How assets are handled

The app is **standalone**: every texture and model is downloaded once at development time and committed to git as an **original** in `apps/web/assets-src/` (`textures/`, `models/`, not deployed); scripts turn the originals into the files served from `apps/web/public/` (`textures/`, `models/`): WebP textures in two sizes (committed) and two simplified ISS models (generated at build). At runtime the frontend requests nothing from third-party hosts, so the app works offline and has no CDN dependency. New assets follow the same path (download, normalize, commit, record source and license here).

The sky (stars and Milky Way) has no asset: it is procedural (doc 05, "Sky").

## Source & license

[Solar System Scope textures](https://www.solarsystemscope.com/textures/) — **CC BY 4.0**, 2k resolution. The license requires attribution: the HUD footer (doc 06), the footer of the MCP widget (doc 04) and the README carry `Textures: Solar System Scope (CC BY 4.0) — https://www.solarsystemscope.com/textures/`.

**Pluto & Charon (S28) come from a second source.** Solar System Scope has no Pluto/Charon map, and the raw NASA New Horizons mosaics only cover the imaged encounter hemisphere (the southern hemisphere was in polar night, leaving a large black no-data region that renders as a black cap on the sphere). So these two use **community texture maps derived from the New Horizons data with the un-imaged areas completed**, hosted on DeviantArt — full-globe, no black no-data. Provenance and authors are recorded in the "Pluto & Charon maps" section below; both are handled the same way (downloaded once, normalised, committed).

## File manifest

All URLs verified responding (HTTP 200) on 2026-06-11. The table lists the originals in `apps/web/assets-src/textures/`. Local file name = body `id` (doc 03); the three non-body files are `saturn-ring.png`, `earth-night.jpg` and `earth-clouds.jpg` (S29).

| Original (`assets-src/textures/`) | Download URL |
|---|---|
| `mercury.jpg` | `https://www.solarsystemscope.com/textures/download/2k_mercury.jpg` |
| `venus.jpg` | `https://www.solarsystemscope.com/textures/download/2k_venus_atmosphere.jpg` |
| `earth.jpg` | `https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg` |
| `earth-night.jpg` | `https://www.solarsystemscope.com/textures/download/2k_earth_nightmap.jpg` |
| `mars.jpg` | `https://www.solarsystemscope.com/textures/download/2k_mars.jpg` |
| `jupiter.jpg` | `https://www.solarsystemscope.com/textures/download/2k_jupiter.jpg` |
| `saturn.jpg` | `https://www.solarsystemscope.com/textures/download/2k_saturn.jpg` |
| `saturn-ring.png` | `https://www.solarsystemscope.com/textures/download/2k_saturn_ring_alpha.png` |
| `uranus.jpg` | `https://www.solarsystemscope.com/textures/download/2k_uranus.jpg` |
| `neptune.jpg` | `https://www.solarsystemscope.com/textures/download/2k_neptune.jpg` |
| `moon.jpg` | `https://www.solarsystemscope.com/textures/download/2k_moon.jpg` |

`pluto.jpg` and `charon.jpg` (S28) are **not** in this auto-fetch table — they come from DeviantArt (tokenized URLs that expire), so they are **manual downloads committed to the repo**, documented in "Pluto & Charon maps" below. `earth-clouds.jpg` is not in it either: it is a reworked map, see "Earth cloud map" below.

**The 18 other moons have no texture file** (the 19 minor moons minus Charon, now textured — S28) — they render with their flat `color` from doc 03 Table 3 (doc 05 materials section). Adding a moon texture means adding its file and id to `TEXTURED_BODY_IDS` (below).

The Sun has no texture: its surface is procedural (doc 05, "The Sun").

`earth-night.jpg` (S14) is **not** a body color map: it is the night-lights map applied to Earth's material only (doc 05, "Earth night lights"). `earth-clouds.jpg` (S29) is the alpha map of Earth's cloud layer, animated in its shader (doc 05); it wraps horizontally.

Total: 11 auto-fetched files (Solar System Scope) + 3 committed by hand (Pluto/Charon, S28, and the reworked Earth clouds) = 14 originals, ≈ 6.3 MB.

**Served files** (`public/textures/`, committed, written by the script below): each JPG becomes `<name>.webp` (2048×1024, WebP quality 82) and `<name>-1k.webp` (1024×512); `saturn-ring.png` (12 KB, alpha) is copied as is. Totals: 2k WebP ≈ 2.40 MB, 1k ≈ 0.68 MB, 3.10 MB in all (the originals are 6.30 MB). The CC BY 4.0 license allows this re-encoding (adaptation with attribution). At the scene's scale the WebP maps render the same as the JPGs (compared per body, site and widget).

## Earth cloud map

`earth-clouds.jpg` is **derived from** the Solar System Scope cloud map (`https://www.solarsystemscope.com/textures/download/2k_earth_clouds.jpg`, CC BY 4.0, adaptation allowed with attribution). The published map shows the continents: clear holes over the Sahara, southern Africa and Australia, a white band over Antarctica. Since the layer drifts (doc 05), those shapes ended up over the oceans.

The reworked map is a mosaic of the same photographed clouds, 2048×1024, greyscale:

- ten copies of the map shifted in longitude, half of them mirrored north-south (which keeps cyclones spinning the right way), joined along irregular soft edges;
- land areas are avoided as sources, except the cloudy ones of the northern hemisphere, and areas already used are avoided too, so no large front visibly repeats;
- beyond about 58° of latitude, a patch of ocean clouds rotated onto each pole replaces the polar ice;
- contrast set for a mean cover of 18 % (23 % in the published map).

It was made once with a throwaway script and committed. **Do not replace it with the published file.**

## Download script — `scripts/download-textures.mjs`

Node 24 (built-in `fetch`) plus `sharp` (root dev dependency) for the encoding:

- The manifest above is hardcoded as `[{ file, sha256, url }]`.
- Download into `apps/web/assets-src/textures/`: a file already there is skipped if its SHA-256 matches (idempotent, offline); a missing one is fetched, and written only if `res.ok`, `content-type` starts with `image/`, the body stays under 4 MiB (read is cut off beyond) and its SHA-256 matches. Any mismatch or failed download names the file (and both hashes) and exits with code 1 before encoding.
- Encode into `apps/web/public/textures/`: every original JPG (manual Pluto/Charon included) to `<name>.webp` and `<name>-1k.webp`, the ring PNG copied; a file newer than its original is skipped.
- Run via the root script `pnpm download-textures` (doc 01), offline once the originals are there; the originals and the encoded files are then committed.

### Integrity

The hashes are those of the committed originals, so a changed or truncated download, or a damaged local original, stops the script. Only the files of the manifest are hashed; the three hand-committed maps rely on git.

To change a map on purpose (a new version published, a rework): check the new image by eye, put its `sha256sum` in the manifest, and commit the script with the original and the re-encoded files. If the published file changed and the current map must stay, keep the committed original (`git checkout`).

## Frontend loading — `@solar/scene3d`, `assets/`

Shared with the MCP widget; an optional `baseUrl` (default `""`, same origin) lets a page load the assets from another origin. `textureUrl(name, { size })` is the one place that names the files: `<name>.webp` (2k, the default) or `<name>-1k.webp`, and `saturn-ring.png` at both sizes. `TEXTURE_NAMES` lists them all: `TEXTURED_BODY_IDS` (the eight planets, `moon`, `pluto`, `charon`), then `saturn-ring`, `earth-night` (S14) and `earth-clouds` (S29).

- **Widget**: `preloadTextures({ baseUrl, only: textureNamesFor(bodyId) })` loads the shown body's 2k maps in parallel (`TextureLoader`) — the body's map plus `saturn-ring`, or `earth-night` and `earth-clouds`; none for a body without a map (most moons, the ISS) — and the view is built once they resolve.
- **Site**: progressive (doc 05, "Boot sequence"). `createTextureSlots(colorOf)` makes one texture per name before any image, a 1×1 pixel of the body's flat color (transparent black for the ring, night and cloud maps); the scene is built on these slots. `AssetStreamer` then loads the 1k maps, later the 2k ones, with `loadTextureImage(name, { size })` (`ImageBitmapLoader`, decoded and flipped off the main thread; `ImageLoader` in Safari and Firefox < 98), and `setTextureImage(texture, image)` swaps each image into its slot, one per frame (GPU copy released first, as the size changes; `flipY` off for an ImageBitmap). Materials and shaders are built once.
- **colorSpace.** Every color map is `SRGBColorSpace` (the default). The one exception is `earth-clouds` (S29): it is used as an **`alphaMap`** (data, not color), so it loads with `THREE.NoColorSpace` — sRGB would skew its midtone alpha (doc 05, "Earth cloud layer").
- A missing texture is non-fatal: the body falls back to flat color (`map` absent ⇒ use `color` — doc 05; on the site, the slot keeps its flat-color pixel). A missing `saturn-ring` entry is non-fatal: Saturn renders without rings (doc 05, "Saturn's rings"). A missing `earth-night` entry is also non-fatal: Earth simply renders without city lights (doc 05, "Earth night lights"). A missing `earth-clouds` entry is non-fatal too: Earth renders without the cloud layer (doc 05, "Earth cloud layer").
- `assets-src/` and `public/textures/` are committed; `public/models/` holds only the two generated models, gitignored (see "ISS model"); `public/textures/.gitkeep` keeps the folder in git.
- **ISS map widget**: `where_is_iss`'s map (doc 04) draws `earth-1k.webp` as an SVG `<image>` from the same origin, under the same CSP (`img-src`), and shows the same credit.
- **`public/_headers`** (copied to `dist/` and read by Cloudflare for the Workers static assets, not served):
  - every file:
    - the site's CSP: `script-src 'self' 'wasm-unsafe-eval'` for the meshopt decoder; `img-src 'self' data: blob:` and `connect-src 'self' blob:` for the images embedded in a GLB (`GLTFLoader` reads them through `blob:` URLs, with `fetch` or `<img>` depending on the browser; its WebP test is a `data:` image); `style-src 'self'` and `worker-src 'self'`, since styles are only set from scripts through the CSSOM and no `blob:` worker is started (`MeshoptDecoder.useWorkers` would need one); `frame-ancestors 'none'`;
    - `Strict-Transport-Security: max-age=31536000`, without `includeSubDomains` or `preload` (the zone's other hosts are not concerned); HSTS is per host, so it also covers `/mcp`. HTTP is redirected to HTTPS by the zone;
    - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`;
  - `/assets/*` (fingerprinted Vite output): `Cache-Control: public, max-age=0, must-revalidate`, revalidated by ETag (304). No long or `immutable` cache: a missing file gets `index.html` with a 200 (SPA fallback) and the headers of this rule, so a request made during a deploy or from an old tab would keep HTML in place of a script;
  - `/textures/*` and `/models/*`: one day of cache plus a week of `stale-while-revalidate` (stable names, so not immutable), and **CORS** `Access-Control-Allow-Origin: *` for the MCP widget, whose sandboxed iframe has an opaque origin and needs CORS to use an image as a WebGL texture.
  `/api/*` and `/mcp*` are Worker responses: `/api/bodies` sets its own `Cache-Control: max-age=30`. The Node dev server (`pnpm dev`, doc 02) serves the same two folders from `public/` with the same header.

## ISS model — `public/models/iss.glb` (S24)

Same handling as the textures: the original is downloaded once and committed as `apps/web/assets-src/models/iss.glb`; the served models are generated from it.

- **Format**: a single self-contained `.glb` (binary glTF, textures embedded if any).
- **Size target**: a few tens of thousands of triangles and ≤ 600 KB for the site, so it renders smoothly on mobile and low-end GPUs (the bloom pass already costs a full-screen pass); no animations, no skinning. The committed original is 2.7 MB and 224 k triangles (meshopt-compressed, see below); the served models have 35 k.
- **License handling**: free-license models only (public domain, CC0, CC BY); source URL, author and license are recorded here, and a CC BY credit goes in the README.
- **Source**:
  - URL: `https://solarsystem.nasa.gov/gltf_embed/2378/` (embedded viewer page) — direct asset: `https://solarsystem.nasa.gov/rails/active_storage/blobs/redirect/…/ISS_stationary.glb`
  - Author: NASA (Solar System Exploration)
  - License: **U.S. Government Work — public domain** (17 U.S.C. § 105)
  - Original committed: `apps/web/assets-src/models/iss.glb` — optimized with `gltf-transform optimize --texture-compress webp --texture-size 128` (original 43 MB → 2.7 MB); the output uses `EXT_meshopt_compression`, decoded by the `MeshoptDecoder` bundled with three
  - No attribution required by the license; the NASA credit is noted here for provenance.
- **Download**: manual (one file, not in the download script).
- **Build** — `apps/web/scripts/build-models.mjs` (run by the site's `dev` and `build` and by the MCP app's `build:widget`, skipped while both outputs are newer than the original and the script) rebuilds the original under Node with gltf-transform and meshoptimizer: meshopt buffers decoded, normals dropped (the model is hard-edged, so per-face normals split every vertex and block simplification; `GLTFLoader` then renders flat shading, the same faceted look), weld + simplify to 15 % of the triangles (meshoptimizer `Permissive` across UV seams and `Prune`, error ≤ 1 % of the extent), re-quantized. Then two outputs:
  - **site — `public/models/iss.glb`**: re-encoded with `EXT_meshopt_compression`, about 533 KB (the script fails above 600 KiB); same look as the original at every zoom of the site;
  - **widget — `public/models/iss-widget.glb`**: described below.
- **Loading**: `preloadModels()` (`@solar/scene3d`, `assets/models.ts`, same optional `baseUrl`), via `GLTFLoader` + `MeshoptDecoder` (both bundled with three, both imported on first use so they stay out of the main bundle). The site loads it after the first frame (idle time, or the first focus on Earth or the ISS) and swaps it for the placeholder sphere; same graceful-fallback policy: a missing/corrupt GLB → `console.warn`, the ISS renders as the S23 flat-color sphere, no crash. Scaling and `userData.bodyId` rules in doc 05 ("Satellites in the scene graph").
- **Widget variant — `public/models/iss-widget.glb`** (generated, gitignored): the MCP widget's CSP allows neither WebAssembly (the meshopt decoder) nor fetching the `blob:` URLs through which `GLTFLoader` reads embedded images. `build-models.mjs` writes the simplified model without compression extension and with its 19 WebP images turned into `data:` URIs. Result: about 0.9 MB, under the script's 1 MiB budget (it fails above), since Cloudflare does not compress `model/gltf-binary`; at widget size the render matches the full model. The widget loads it with `preloadSandboxedModels()`, which decodes the images through `<img>` (`img-src data:`) instead of `fetch` + `createImageBitmap`, and bundles no meshopt decoder.

## Pluto & Charon maps — `assets-src/textures/{pluto,charon}.jpg` (S28)

Full-globe equirectangular (2:1) texture maps derived from **NASA New Horizons** data with the un-imaged hemisphere completed by the artists (the raw NASA mosaics have a large black no-data region — see the "Source & license" note). Committed like the other textures, but **manual downloads** (not in the auto-fetch manifest) because the DeviantArt CDN URLs are tokenized and expire — the ISS-GLB precedent.

- **Sources** (DeviantArt art pages, retrieved 2026-06-13):
  - Pluto: *Pluto Texture Map (Fixed Blur Unmaped Areas)* by **4stron4omi4** — `https://www.deviantart.com/4stron4omi4/art/Pluto-Texture-Map-Fixed-Blur-Unmaped-Areas-1101489593` (New-Horizons-based, un-imaged areas blurred-in; preview capped at 1264×632, upscaled).
  - Charon: *Charon Texture Map Mixed* by **bob3studios** — `https://www.deviantart.com/bob3studios/art/Charon-Texture-Map-Mixed-766281881` (New-Horizons-based, colorized; downloaded at 2048×1024).
- **License**: DeviantArt fan-made derivatives of public-domain NASA New Horizons imagery; credited to their authors here (and in the README) for attribution/provenance. The footer attribution line stays Solar System Scope, unchanged.
- **Normalisation** (one-off, at download): each fetched via the page's wixmp image URL, then `magick <src> -resize 2048x1024! -colorspace sRGB -interlace none -strip -quality 90 <id>.jpg` to match the other body maps' format (2048×1024 baseline sRGB). Re-fetch the wixmp URL from the art page if it 403s (the token expires); the committed files are the reference copies (encoded to WebP like the others).
- **Graceful fallback**: identical to every other texture — a missing/invalid file → `console.warn`, Pluto/Charon render with their flat `color` from doc 03 (Pluto `#D9C8A8`, Charon `#9C8E80`), no crash.
