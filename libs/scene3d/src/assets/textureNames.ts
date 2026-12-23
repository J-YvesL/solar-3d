import * as THREE from "three";

// The texture files of the scene (doc 08): names, sizes, load options, URL and color space.

const TEXTURED_BODY_IDS = [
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
export function colorSpaceOf(name: string): THREE.ColorSpace {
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
