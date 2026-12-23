import * as THREE from "three";
import { TEXTURE_NAMES, colorSpaceOf } from "./textureNames";
import type { TextureImage } from "./textures";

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
