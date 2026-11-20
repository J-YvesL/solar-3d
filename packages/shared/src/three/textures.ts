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

export interface AssetOptions {
  /** Origin the assets are served from; "" (default) = same origin as the page. */
  baseUrl?: string;
}

export interface TextureOptions extends AssetOptions {
  /** Load only these texture names (see `textureNamesFor`); all of them when omitted. */
  only?: readonly string[];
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
export async function preloadTextures({ baseUrl = "", only }: TextureOptions = {}): Promise<
  Map<string, THREE.Texture>
> {
  const loader = new THREE.TextureLoader();

  // colorSpace defaults to sRGB (color maps); data maps (e.g. the clouds alphaMap, S29)
  // pass NoColorSpace so their values are read linearly and the alpha isn't skewed.
  const load = (name: string, ext: string, colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace) =>
    loader
      .loadAsync(`${baseUrl}/textures/${name}.${ext}`)
      .then((t) => {
        t.colorSpace = colorSpace;
        return [name, t] as const;
      })
      .catch(() => {
        console.warn(`texture missing: ${name}`);
        return null;
      });

  const wanted = (name: string) => only === undefined || only.includes(name);
  const entries = await Promise.all([
    ...TEXTURED_BODY_IDS.filter(wanted).map((id) => load(id, "jpg")),
    ...(wanted(RING_TEXTURE) ? [load(RING_TEXTURE, "png")] : []),
    ...(wanted(NIGHT_TEXTURE) ? [load(NIGHT_TEXTURE, "jpg")] : []),
    ...(wanted(CLOUD_TEXTURE) ? [load(CLOUD_TEXTURE, "jpg", THREE.NoColorSpace)] : []),
  ]);

  return new Map(
    entries.filter((e): e is readonly [string, THREE.Texture] => e !== null),
  );
}
