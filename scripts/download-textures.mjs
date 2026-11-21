// Textures (doc 08): downloads the original maps into apps/web/assets-src/textures/ (committed,
// not deployed), then encodes what the site and the widget load into apps/web/public/textures/:
// each map as WebP at its original 2k size and as a 1k variant `<name>-1k.webp` (fast first
// frame, ISS map), Saturn's ring PNG copied as is. Re-encodes only what is older than its source.
//
// Usage: pnpm download-textures (offline once the originals are there).
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "fs";
import { basename, extname, join } from "path";
import sharp from "sharp";

const SOURCE_DIR = "apps/web/assets-src/textures";
const TEXTURES_DIR = "apps/web/public/textures";
/** WebP quality of the encoded maps (doc 08): no visible loss at the scene's scale. */
const WEBP_QUALITY = 82;
/** Width of the light variant; the maps are 2:1 equirectangular. */
const LIGHT_WIDTH = 1024;

const MANIFEST = [
  { file: "sun.jpg", url: "https://www.solarsystemscope.com/textures/download/2k_sun.jpg" },
  { file: "mercury.jpg", url: "https://www.solarsystemscope.com/textures/download/2k_mercury.jpg" },
  {
    file: "venus.jpg",
    url: "https://www.solarsystemscope.com/textures/download/2k_venus_atmosphere.jpg",
  },
  {
    file: "earth.jpg",
    url: "https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg",
  },
  {
    file: "earth-night.jpg",
    url: "https://www.solarsystemscope.com/textures/download/2k_earth_nightmap.jpg",
  },
  {
    file: "earth-clouds.jpg",
    url: "https://www.solarsystemscope.com/textures/download/2k_earth_clouds.jpg",
  },
  { file: "mars.jpg", url: "https://www.solarsystemscope.com/textures/download/2k_mars.jpg" },
  { file: "jupiter.jpg", url: "https://www.solarsystemscope.com/textures/download/2k_jupiter.jpg" },
  { file: "saturn.jpg", url: "https://www.solarsystemscope.com/textures/download/2k_saturn.jpg" },
  {
    file: "saturn-ring.png",
    url: "https://www.solarsystemscope.com/textures/download/2k_saturn_ring_alpha.png",
  },
  { file: "uranus.jpg", url: "https://www.solarsystemscope.com/textures/download/2k_uranus.jpg" },
  { file: "neptune.jpg", url: "https://www.solarsystemscope.com/textures/download/2k_neptune.jpg" },
  { file: "moon.jpg", url: "https://www.solarsystemscope.com/textures/download/2k_moon.jpg" },
  // NOTE: pluto.jpg and charon.jpg (S28) are NOT auto-fetched here — their source is
  // DeviantArt (tokenized, expiring CDN URLs), so they are manual downloads committed to
  // the repo, like the ISS GLB. Provenance, authors and the 2048×1024 normalisation step
  // are documented in doc 08 ("Pluto & Charon maps").
];

mkdirSync(SOURCE_DIR, { recursive: true });
mkdirSync(TEXTURES_DIR, { recursive: true });

let failed = 0;

for (const { file, url } of MANIFEST) {
  const dest = join(SOURCE_DIR, file);

  if (existsSync(dest) && statSync(dest).size > 10_000) {
    console.log(`  skip  ${file}`);
    continue;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.startsWith("image/")) throw new Error(`unexpected content-type: ${ct}`);
    writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
    console.log(`  ✓  ${file}`);
  } catch (err) {
    console.error(`  ✗  ${file}: ${err.message}`);
    failed++;
  }
}

if (failed > 0) {
  console.error(`\n${failed} file(s) failed.`);
  process.exit(1);
}

const mtime = (path) => (existsSync(path) ? statSync(path).mtimeMs : -1);

/** Writes `output` from `source` unless it is already newer. */
async function encode(source, output, transform) {
  if (mtime(output) > mtime(source)) return false;
  writeFileSync(output, await transform(sharp(source)).toBuffer());
  return true;
}

let encoded = 0;
for (const file of readdirSync(SOURCE_DIR).sort()) {
  const source = join(SOURCE_DIR, file);
  if (extname(file) === ".png") {
    // Saturn's ring: a tiny alpha strip, served as is.
    const output = join(TEXTURES_DIR, file);
    if (mtime(output) <= mtime(source)) {
      copyFileSync(source, output);
      encoded++;
    }
    continue;
  }
  if (extname(file) !== ".jpg") continue;
  const name = basename(file, ".jpg");
  const webp = (image) => image.webp({ quality: WEBP_QUALITY, effort: 6 });
  if (await encode(source, join(TEXTURES_DIR, `${name}.webp`), webp)) encoded++;
  const light = (image) => webp(image.resize({ width: LIGHT_WIDTH, height: LIGHT_WIDTH / 2 }));
  if (await encode(source, join(TEXTURES_DIR, `${name}-1k.webp`), light)) encoded++;
}
console.log(`\nAll textures ready (${encoded} file(s) encoded).`);
