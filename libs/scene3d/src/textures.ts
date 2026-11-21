import * as THREE from "three";

const TEXTURED_BODY_IDS = [
  "sun",
  "mercury",
  "venus",
  "earth",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "moon",
  "pluto", // S28
  "charon", // S28
];
const RING_TEXTURE = "saturn-ring";
const NIGHT_TEXTURE = "earth-night"; // S14 — Earth emissive night map
const CLOUD_TEXTURE = "earth-clouds"; // S29 — Earth cloud layer (used as alphaMap)

/** Every texture name the scene can use: body maps, then the non-body layers. */
export const TEXTURE_NAMES: readonly string[] = [
  ...TEXTURED_BODY_IDS,
  RING_TEXTURE,
  NIGHT_TEXTURE,
  CLOUD_TEXTURE,
];

/** Texture resolution: the 2k originals, or the light 1k variants (doc 08). */
export type TextureSize = "1k" | "2k";

export interface AssetOptions {
  /** Origin the assets are served from; "" (default) = same origin as the page. */
  baseUrl?: string;
}

export interface TextureOptions extends AssetOptions {
  /** Load only these texture names (see `textureNamesFor`); all of them when omitted. */
  only?: readonly string[];
  /** Resolution to load (default 2k). */
  size?: TextureSize;
}

/** URL of a texture file: `<name>.webp` or `<name>-1k.webp`; the ring is one small PNG. */
export function textureUrl(
  name: string,
  { baseUrl = "", size = "2k" }: TextureOptions = {},
): string {
  if (name === RING_TEXTURE) return `${baseUrl}/textures/${name}.png`;
  return `${baseUrl}/textures/${name}${size === "1k" ? "-1k" : ""}.webp`;
}

/**
 * Color space of a texture: sRGB for color maps; the clouds alphaMap (S29) is a data map,
 * read linearly so its alpha is not skewed.
 */
function colorSpaceOf(name: string): THREE.ColorSpace {
  return name === CLOUD_TEXTURE ? THREE.NoColorSpace : THREE.SRGBColorSpace;
}

/**
 * Texture names one body needs on its own: its surface map (when it has one), plus
 * Saturn's ring and Earth's night lights and clouds. Bodies without a map (most moons,
 * the ISS) need none: they render in their flat color, or as the GLB model.
 */
export function textureNamesFor(bodyId: string): string[] {
  const names = TEXTURED_BODY_IDS.includes(bodyId) ? [bodyId] : [];
  if (bodyId === "saturn") names.push(RING_TEXTURE);
  if (bodyId === "earth") names.push(NIGHT_TEXTURE, CLOUD_TEXTURE);
  return names;
}

/** Preloads the body textures in parallel. Missing textures are non-fatal (console.warn). */
export async function preloadTextures(
  options: TextureOptions = {},
): Promise<Map<string, THREE.Texture>> {
  const loader = new THREE.TextureLoader();
  const { only } = options;
  const wanted = TEXTURE_NAMES.filter((name) => only === undefined || only.includes(name));
  const entries = await Promise.all(
    wanted.map((name) =>
      loader
        .loadAsync(textureUrl(name, options))
        .then((texture) => {
          texture.colorSpace = colorSpaceOf(name);
          return [name, texture] as const;
        })
        .catch(() => {
          console.warn(`texture missing: ${name}`);
          return null;
        }),
    ),
  );
  return new Map(entries.filter((e): e is readonly [string, THREE.Texture] => e !== null));
}

/**
 * One placeholder texture per name, for a scene built before its images arrive (the site's
 * progressive boot, doc 05): a 1×1 pixel of `placeholderColor(name)` (a body's flat color),
 * or transparent black when it returns null (rings, night lights, clouds: nothing shown).
 * `setTextureImage()` later swaps the real image into the same texture, so the materials
 * and their shaders are built once.
 */
export function createTextureSlots(
  placeholderColor: (name: string) => string | null,
): Map<string, THREE.Texture> {
  const slots = new Map<string, THREE.Texture>();
  for (const name of TEXTURE_NAMES) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    const color = placeholderColor(name);
    if (context !== null && color !== null) {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
    }
    const texture = new THREE.Texture(canvas);
    texture.colorSpace = colorSpaceOf(name);
    texture.needsUpdate = true;
    slots.set(name, texture);
  }
  return slots;
}

/** A decoded texture image: an ImageBitmap where the browser decodes it reliably. */
export type TextureImage = ImageBitmap | HTMLImageElement;

/**
 * Whether `createImageBitmap` with its options can be trusted: not in Safari nor in Firefox
 * before 98 — the same test as three's GLTFLoader.
 */
function canUseImageBitmap(): boolean {
  if (typeof createImageBitmap === "undefined") return false;
  const userAgent = navigator.userAgent;
  if (/^((?!chrome|android).)*safari/i.test(userAgent)) return false;
  const firefox = /Firefox\/([0-9]+)\./.exec(userAgent);
  return firefox === null || Number(firefox[1]) >= 98;
}

/**
 * Loads the image of a texture file; null when it is missing (console.warn). Decoded off
 * the main thread as an ImageBitmap, already flipped, so the GPU upload does no decoding
 * nor flipping; a plain image elsewhere.
 */
export async function loadTextureImage(
  name: string,
  options: TextureOptions = {},
): Promise<TextureImage | null> {
  const url = textureUrl(name, options);
  try {
    if (!canUseImageBitmap()) return await new THREE.ImageLoader().loadAsync(url);
    const loader = new THREE.ImageBitmapLoader();
    loader.setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" });
    return await loader.loadAsync(url);
  } catch {
    console.warn(`texture missing: ${name} (${options.size ?? "2k"})`);
    return null;
  }
}

/**
 * Swaps a new image into a texture (a slot of `createTextureSlots()`). The GPU copy is
 * released first: its size changes, and WebGL2 texture storage is immutable. An ImageBitmap
 * comes already flipped (WebGL ignores `flipY` for it).
 */
export function setTextureImage(texture: THREE.Texture, image: TextureImage): void {
  texture.image = image;
  texture.flipY = !(image instanceof ImageBitmap);
  texture.dispose();
  texture.needsUpdate = true;
}
