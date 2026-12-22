// @solar/scene3d — scene building blocks shared by the site (SceneManager) and the
// MCP widget: body meshes, Saturn's rings, Earth clouds and night lights, starfield,
// ISS model preparation, texture and model loaders. No react.
export type { SceneBody } from "./bodyMeshes";
export {
  STARFIELD_RADIUS,
  createStarfield,
  createSunMesh,
  createSunLights,
  prepareSatelliteGltf,
} from "./bodyMeshes";
export {
  setOrbitPosition,
  createOrbitFrame,
  createTiltGroup,
  spinRadians,
  createBodyObject,
  decorateBody,
} from "./bodyFrame";
export type { TextureImage, TextureSize } from "./textures";
export {
  TEXTURE_NAMES,
  createTextureSlots,
  loadTextureImage,
  preloadTextures,
  setTextureImage,
  textureNamesFor,
} from "./textures";
export { preloadModels, preloadSandboxedModels } from "./models";
export { disposeObject } from "./dispose";
export { AnimationTime } from "./animationTime";
