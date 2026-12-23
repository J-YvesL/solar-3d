// Textures (doc 08): downloads the original maps into apps/web/assets-src/textures/ (committed,
// not deployed), then encodes what the site and the widget load into apps/web/public/textures/:
// each map as WebP at its original 2k size and as a 1k variant `<name>-1k.webp` (fast first
// frame, ISS map), Saturn's ring PNG copied as is. Re-encodes only what is older than its source.
//
// Each original of the manifest is checked against its SHA-256, downloaded or already there.
//
// Usage: pnpm download-textures (offline once the originals are there).
import { createHash } from "crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "fs";
import { basename, extname, join } from "path";
import sharp from "sharp";

const SOURCE_DIR = "apps/web/assets-src/textures";
const TEXTURES_DIR = "apps/web/public/textures";
/** WebP quality of the encoded maps (doc 08): no visible loss at the scene's scale. */
const WEBP_QUALITY = 82;
/** Width of the light variant; the maps are 2:1 equirectangular. */
const LIGHT_WIDTH = 1024;
/** Largest download accepted; the biggest original is about 1 MiB. */
const MAX_BYTES = 4 * 1024 * 1024;

// To change a map on purpose: check the new file by eye, then put its `sha256sum` here.
const MANIFEST = [
  {
    file: "mercury.jpg",
    sha256: "5a5c80607f643496bac9a631e71957def35ed788895f18b678ac849c2b38e48a",
    url: "https://www.solarsystemscope.com/textures/download/2k_mercury.jpg",
  },
  {
    file: "venus.jpg",
    sha256: "225012ad4911730605c4e189ca2a3bf674fce50cc48aab4102b936b47d6991ac",
    url: "https://www.solarsystemscope.com/textures/download/2k_venus_atmosphere.jpg",
  },
  {
    file: "earth.jpg",
    sha256: "767ee1dc6eb3802699bfccf6f264880f8acd0b80de3191cd24984fe279b07b7c",
    url: "https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg",
  },
  {
    file: "earth-night.jpg",
    sha256: "c16fd1bc096ab91a5c5265c6ff9847c43f489f2e2ee790ccdbcbd03251cf3a5a",
    url: "https://www.solarsystemscope.com/textures/download/2k_earth_nightmap.jpg",
  },
  {
    file: "mars.jpg",
    sha256: "2d187f3e77a98eaa8cea5f4cc722f633c122ef170b9e94ace6b5fb6cbc3f8e01",
    url: "https://www.solarsystemscope.com/textures/download/2k_mars.jpg",
  },
  {
    file: "jupiter.jpg",
    sha256: "b0f04d005350252636b0e3396fc592548cbd9e9126b269d32d5c6abd4b0e4f2b",
    url: "https://www.solarsystemscope.com/textures/download/2k_jupiter.jpg",
  },
  {
    file: "saturn.jpg",
    sha256: "54a900ca9bf7ab62e70f862852759abdf342e6d6436a95a2fe9ebdb6bcd3bbac",
    url: "https://www.solarsystemscope.com/textures/download/2k_saturn.jpg",
  },
  {
    file: "saturn-ring.png",
    sha256: "4b0644b2f3ef259fd0bfaedd9dc52f9e7d9738f65f50363e8c4dd19f650d7334",
    url: "https://www.solarsystemscope.com/textures/download/2k_saturn_ring_alpha.png",
  },
  {
    file: "uranus.jpg",
    sha256: "d15239d46f82d3ea13d2b260b5b29b2a382f42f2916dae0694d0387b1204a09d",
    url: "https://www.solarsystemscope.com/textures/download/2k_uranus.jpg",
  },
  {
    file: "neptune.jpg",
    sha256: "cb42ea82709741d28b0af44d8b283cbc6dbd0c521a7f0e1e1e010ade00977df6",
    url: "https://www.solarsystemscope.com/textures/download/2k_neptune.jpg",
  },
  {
    file: "moon.jpg",
    sha256: "2764ba6535ea0481a062846ee033cc7a909dae05b31a8fd13f3e98f3a7fd92bd",
    url: "https://www.solarsystemscope.com/textures/download/2k_moon.jpg",
  },
  // NOTE: pluto.jpg and charon.jpg (S28) are NOT auto-fetched here — their source is
  // DeviantArt (tokenized, expiring CDN URLs), so they are manual downloads committed to
  // the repo, like the ISS GLB. Provenance, authors and the 2048×1024 normalisation step
  // are documented in doc 08 ("Pluto & Charon maps").
  // earth-clouds.jpg is not fetched either: it is a reworked map, committed (doc 08, "Earth
  // cloud map"). The published one shows the continents.
];

mkdirSync(SOURCE_DIR, { recursive: true });
mkdirSync(TEXTURES_DIR, { recursive: true });

const sha256Of = (data) => createHash("sha256").update(data).digest("hex");

/** The body of `res`, refused as soon as it passes MAX_BYTES. */
async function readBody(res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error(`larger than ${MAX_BYTES} bytes`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

let failed = 0;

for (const { file, url, sha256 } of MANIFEST) {
  const dest = join(SOURCE_DIR, file);

  if (existsSync(dest)) {
    const actual = sha256Of(readFileSync(dest));
    if (actual === sha256) {
      console.log(`  skip  ${file}`);
    } else {
      console.error(
        `  ✗  ${file}: ${dest} has SHA-256 ${actual}, expected ${sha256}. ` +
          `Restore it (git checkout -- ${dest}) or delete it to download it again; ` +
          `if the change is intended, update its hash in this script.`,
      );
      failed++;
    }
    continue;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.startsWith("image/")) throw new Error(`unexpected content-type: ${ct}`);
    const data = await readBody(res);
    const actual = sha256Of(data);
    if (actual !== sha256) throw new Error(`SHA-256 ${actual}, expected ${sha256}; not written`);
    writeFileSync(dest, data);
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
