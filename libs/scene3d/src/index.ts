// @solar/scene3d — scene building blocks shared by the site (SceneManager) and the
// MCP widget: body meshes, Saturn's rings, Earth clouds and night lights, sky,
// ISS model preparation, texture and model loaders. No react.
export type { SceneBody } from "#src/body/bodyMesh";
export { createSunHalo, createSunMesh } from "#src/sun/sun";
export { SUN_DISPLAY_RADIUS, SUN_HALO_EXTENT } from "#src/sun/sun.shaders";
export { AnimationTime, timeUniform } from "#src/effects/animationTime";
export { DITHER_GLSL, SIMPLEX_NOISE_GLSL, SPHERE_VERTEX_GLSL } from "#src/effects/shaderChunks";
export { createSunLights } from "#src/sun/sunLights";
export { prepareSatelliteGltf } from "#src/body/satellite";
export { createSky } from "#src/sky/sky";
export {
  setOrbitPosition,
  createOrbitFrame,
  createTiltGroup,
  spinRadians,
} from "#src/body/bodyFrame";
export { createBodyObject, decorateBody } from "#src/body/bodyObject";
export type { TextureSize } from "#src/assets/textureNames";
export { TEXTURE_NAMES, textureNamesFor } from "#src/assets/textureNames";
export type { TextureImage } from "#src/assets/textures";
export { loadTextureImage, preloadTextures } from "#src/assets/textures";
export { createTextureSlots, setTextureImage } from "#src/assets/textureSlots";
export { preloadModels, preloadSandboxedModels } from "#src/assets/models";
export { disposeObject } from "#src/dispose";
