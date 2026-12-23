import * as THREE from "three";
import { TEXTURE_NAMES, colorSpaceOf, textureUrl, type TextureOptions } from "./textureNames";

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
