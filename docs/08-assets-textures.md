# 08 — Texture & Model Assets

## How assets are handled

The app is **standalone**: every texture and model is downloaded once at development time, committed to git, and served from `apps/web/public/` (`textures/`, `models/`). At runtime the frontend requests nothing from third-party hosts, so the app works offline and has no CDN dependency. New assets follow the same path (download, normalize, commit, record source and license here).

## Source & license

[Solar System Scope textures](https://www.solarsystemscope.com/textures/) — **CC BY 4.0**, 2k resolution. The license requires attribution: the HUD footer (doc 06), the footer of the MCP widget (doc 04) and the README carry `Textures: Solar System Scope (CC BY 4.0) — https://www.solarsystemscope.com/textures/`.

**Pluto & Charon (S28) come from a second source.** Solar System Scope has no Pluto/Charon map, and the raw NASA New Horizons mosaics only cover the imaged encounter hemisphere (the southern hemisphere was in polar night, leaving a large black no-data region that renders as a black cap on the sphere). So these two use **community texture maps derived from the New Horizons data with the un-imaged areas completed**, hosted on DeviantArt — full-globe, no black no-data. Provenance and authors are recorded in the "Pluto & Charon maps" section below; both are handled the same way (downloaded once, normalised, committed).

## File manifest

All URLs verified responding (HTTP 200) on 2026-06-11. Local file name = body `id` (doc 03); the three non-body files are `saturn-ring.png`, `earth-night.jpg` and `earth-clouds.jpg` (S29).

| Local file (`public/textures/`) | Download URL |
|---|---|
| `sun.jpg` | `https://www.solarsystemscope.com/textures/download/2k_sun.jpg` |
| `mercury.jpg` | `https://www.solarsystemscope.com/textures/download/2k_mercury.jpg` |
| `venus.jpg` | `https://www.solarsystemscope.com/textures/download/2k_venus_atmosphere.jpg` |
| `earth.jpg` | `https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg` |
| `earth-night.jpg` | `https://www.solarsystemscope.com/textures/download/2k_earth_nightmap.jpg` |
| `earth-clouds.jpg` | `https://www.solarsystemscope.com/textures/download/2k_earth_clouds.jpg` |
| `mars.jpg` | `https://www.solarsystemscope.com/textures/download/2k_mars.jpg` |
| `jupiter.jpg` | `https://www.solarsystemscope.com/textures/download/2k_jupiter.jpg` |
| `saturn.jpg` | `https://www.solarsystemscope.com/textures/download/2k_saturn.jpg` |
| `saturn-ring.png` | `https://www.solarsystemscope.com/textures/download/2k_saturn_ring_alpha.png` |
| `uranus.jpg` | `https://www.solarsystemscope.com/textures/download/2k_uranus.jpg` |
| `neptune.jpg` | `https://www.solarsystemscope.com/textures/download/2k_neptune.jpg` |
| `moon.jpg` | `https://www.solarsystemscope.com/textures/download/2k_moon.jpg` |

`pluto.jpg` and `charon.jpg` (S28) are **not** in this auto-fetch table — they come from DeviantArt (tokenized URLs that expire), so they are **manual downloads committed to the repo**, documented in "Pluto & Charon maps" below.

**The 18 other moons have no texture file** (the 19 minor moons minus Charon, now textured — S28) — they render with their flat `color` from doc 03 Table 3 (doc 05 materials section). Adding a moon texture means adding its file and id to `TEXTURED_BODY_IDS` (below).

`earth-night.jpg` (S14) is **not** a body color map: it is the night-lights map applied to Earth's material only (doc 05, "Earth night lights"). `earth-clouds.jpg` (S29) is the alpha map of Earth's cloud layer.

Total: 13 auto-fetched files (Solar System Scope) + 2 manual files (Pluto/Charon, S28) = 15 textures, ≈ 7 MB.

## Download script — `scripts/download-textures.mjs`

Plain Node 24 (built-in `fetch`), no dependencies:

- The manifest above is hardcoded as `[{ file, url }]`.
- Creates `apps/web/public/textures` if needed.
- For each entry: skips the file if it already exists with size > 10 kB (idempotent); otherwise fetches it, checks `res.ok` and that `content-type` starts with `image/`, and writes it.
- Prints a per-file ✓/✗ summary and exits with code 1 if any file failed.
- Run via the root script `pnpm download-textures` (doc 01); the downloaded files are then committed.

## Frontend loading — `@solar/scene3d`, `textures.ts`

Shared with the MCP widget; an optional `baseUrl` (default `""`, same origin) lets a page load the assets from another origin, and an optional `only` restricts the load to some names. The site calls `preloadTextures()` with no argument (every texture); the widget passes its asset origin and `only: textureNamesFor(bodyId)` — the body's map plus `saturn-ring`, or `earth-night` and `earth-clouds`; none for a body without a map (most moons, the ISS).

```ts
const TEXTURED_BODY_IDS = ["sun","mercury","venus","earth","mars","jupiter","saturn","uranus","neptune","moon","pluto","charon"];
const RING_TEXTURE = "saturn-ring";
const NIGHT_TEXTURE = "earth-night";   // S14 — Earth emissive night map
const CLOUD_TEXTURE = "earth-clouds";  // S29 — Earth cloud layer (alphaMap, NoColorSpace)

export async function preloadTextures({ baseUrl = "", only }: TextureOptions = {}): Promise<Map<string, THREE.Texture>> {
  const loader = new THREE.TextureLoader();
  const load = (name: string, ext: string, colorSpace = THREE.SRGBColorSpace) =>
    loader.loadAsync(`${baseUrl}/textures/${name}.${ext}`)
      .then((t) => { t.colorSpace = colorSpace; return [name, t] as const; })
      .catch(() => { console.warn(`texture missing: ${name}`); return null; });
  const wanted = (name: string) => only === undefined || only.includes(name);
  const entries = await Promise.all([
    ...TEXTURED_BODY_IDS.filter(wanted).map((id) => load(id, "jpg")),
    ...(wanted(RING_TEXTURE) ? [load(RING_TEXTURE, "png")] : []),
    ...(wanted(NIGHT_TEXTURE) ? [load(NIGHT_TEXTURE, "jpg")] : []),
    ...(wanted(CLOUD_TEXTURE) ? [load(CLOUD_TEXTURE, "jpg", THREE.NoColorSpace)] : []),
  ]);
  return new Map(entries.filter((e) => e !== null));
}
```

- Called during app boot **in parallel** with the API fetch and `preloadModels()` (doc 04 boot sequence); the scene is built once all resolve.
- **colorSpace.** Every color map is `SRGBColorSpace` (the default). The one exception is `earth-clouds` (S29): it is used as an **`alphaMap`** (data, not color), so it loads with `THREE.NoColorSpace` — sRGB would skew its midtone alpha (doc 05, "Earth cloud layer").
- A missing texture is non-fatal: the body falls back to flat color (`map` absent ⇒ use `color` — doc 05). A missing `earth-night` entry is also non-fatal: Earth simply renders without city lights (doc 05, "Earth night lights"). A missing `earth-clouds` entry is non-fatal too: Earth renders without the cloud layer (doc 05, "Earth cloud layer").
- `public/textures/` and `public/models/` are committed (not in `.gitignore`), except the generated `iss-widget.glb` (see "ISS model"); `public/textures/.gitkeep` keeps the folder in git.
- **ISS map widget**: `where_is_iss`'s map (doc 04) draws `earth.jpg` as an SVG `<image>` from the same origin, under the same CSP (`img-src`), and shows the same credit.
- **`public/_headers`** (copied to `dist/` and read by Cloudflare for the Workers static assets, not served):
  - every file: the site's CSP (`script-src 'self' 'wasm-unsafe-eval'` for the meshopt decoder, `img-src`/`connect-src` with `data:` and `blob:` for the images embedded in a GLB, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`;
  - `/assets/*` (fingerprinted Vite output): `Cache-Control: public, max-age=31536000, immutable`;
  - `/textures/*` and `/models/*`: one day of cache plus a week of `stale-while-revalidate` (stable names, so not immutable), and **CORS** `Access-Control-Allow-Origin: *` for the MCP widget, whose sandboxed iframe has an opaque origin and needs CORS to use an image as a WebGL texture.
  `/api/*` and `/mcp*` are Worker responses: `/api/bodies` sets its own `Cache-Control: max-age=30`. The Node dev server (`pnpm dev`, doc 02) serves the same two folders from `public/` with the same header.

## ISS model — `public/models/iss.glb` (S24)

Same handling as the textures: downloaded once at development time, committed, served from `apps/web/public/models/`.

- **Format**: a single self-contained `.glb` (binary glTF, textures embedded if any).
- **Size target**: ~15 000 triangles and ~2 MB, so it renders smoothly on mobile and low-end GPUs (the bloom pass already costs a full-screen pass); no animations, no skinning. The committed file is 2.7 MB (meshopt-compressed, see below).
- **License handling**: free-license models only (public domain, CC0, CC BY); source URL, author and license are recorded here, and a CC BY credit goes in the README.
- **Source**:
  - URL: `https://solarsystem.nasa.gov/gltf_embed/2378/` (embedded viewer page) — direct asset: `https://solarsystem.nasa.gov/rails/active_storage/blobs/redirect/…/ISS_stationary.glb`
  - Author: NASA (Solar System Exploration)
  - License: **U.S. Government Work — public domain** (17 U.S.C. § 105)
  - File committed: `apps/web/public/models/iss.glb` — optimized with `gltf-transform optimize --texture-compress webp --texture-size 128` (original 43 MB → 2.7 MB); the output uses `EXT_meshopt_compression`, decoded by the `MeshoptDecoder` bundled with three
  - No attribution required by the license; the NASA credit is noted here for provenance.
- **Download**: manual (one file, not in the download script).
- **Loading**: `preloadModels()` (`@solar/scene3d`, `models.ts`, same optional `baseUrl`) at boot alongside the textures, via `GLTFLoader` + `MeshoptDecoder` (both bundled with three), same `Promise.all`, same graceful-fallback policy: a missing/corrupt GLB → `console.warn`, the ISS renders as the S23 flat-color sphere, no crash. Scaling and `userData.bodyId` rules in doc 05 ("Satellites in the scene graph").
- **Widget variant — `public/models/iss-widget.glb`** (generated, gitignored): the MCP widget's CSP allows neither WebAssembly (the meshopt decoder) nor fetching the `blob:` URLs through which `GLTFLoader` reads embedded images. `apps/web/scripts/build-widget-model.mjs` (run by the MCP app's `build:widget`, skipped while up to date) rebuilds `iss.glb` under Node with gltf-transform and meshoptimizer: meshopt buffers decoded, normals dropped (the model is hard-edged, so per-face normals split every vertex and block simplification; `GLTFLoader` then renders flat shading, the same faceted look), weld + simplify to 15 % of the triangles (meshoptimizer `Permissive` across UV seams and `Prune`, error ≤ 1 % of the extent), re-quantized, and its 19 WebP images turned into `data:` URIs. Result: about 0.9 MB, under the script's 1 MiB budget (it fails above), since Cloudflare does not compress `model/gltf-binary`; at widget size the render matches the full model. The widget loads it with `preloadSandboxedModels()`, which decodes the images through `<img>` (`img-src data:`) instead of `fetch` + `createImageBitmap`, and bundles no meshopt decoder.

## Pluto & Charon maps — `public/textures/{pluto,charon}.jpg` (S28)

Full-globe equirectangular (2:1) texture maps derived from **NASA New Horizons** data with the un-imaged hemisphere completed by the artists (the raw NASA mosaics have a large black no-data region — see the "Source & license" note). Committed like the other textures, but **manual downloads** (not in the auto-fetch manifest) because the DeviantArt CDN URLs are tokenized and expire — the ISS-GLB precedent.

- **Sources** (DeviantArt art pages, retrieved 2026-06-13):
  - Pluto: *Pluto Texture Map (Fixed Blur Unmaped Areas)* by **4stron4omi4** — `https://www.deviantart.com/4stron4omi4/art/Pluto-Texture-Map-Fixed-Blur-Unmaped-Areas-1101489593` (New-Horizons-based, un-imaged areas blurred-in; preview capped at 1264×632, upscaled).
  - Charon: *Charon Texture Map Mixed* by **bob3studios** — `https://www.deviantart.com/bob3studios/art/Charon-Texture-Map-Mixed-766281881` (New-Horizons-based, colorized; downloaded at 2048×1024).
- **License**: DeviantArt fan-made derivatives of public-domain NASA New Horizons imagery; credited to their authors here (and in the README) for attribution/provenance. The footer attribution line stays Solar System Scope, unchanged.
- **Normalisation** (one-off, at download): each fetched via the page's wixmp image URL, then `magick <src> -resize 2048x1024! -colorspace sRGB -interlace none -strip -quality 90 <id>.jpg` to match the other body maps' format (2048×1024 baseline sRGB). Re-fetch the wixmp URL from the art page if it 403s (the token expires); the committed files are the reference copies.
- **Graceful fallback**: identical to every other texture — a missing/invalid file → `console.warn`, Pluto/Charon render with their flat `color` from doc 03 (Pluto `#D9C8A8`, Charon `#9C8E80`), no crash.
