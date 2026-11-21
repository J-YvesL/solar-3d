// @solar/scene3d — scene building blocks shared by the site (SceneManager) and the
// MCP widget: body meshes, Saturn's rings, Earth clouds and night lights, starfield,
// ISS model preparation, texture and model loaders. No react.
export type { SceneBody } from "./bodyMeshes";
export {
  createStarfield,
  createSun,
  createBodyMesh,
  prepareSatelliteGltf,
  createSaturnRings,
  createEarthClouds,
} from "./bodyMeshes";
export { applyEarthNightLights } from "./earthNightLights";
export type { OrientedBody } from "./bodyFrame";
export {
  setOrbitPosition,
  createOrbitFrame,
  createTiltGroup,
  spinRadians,
  createBodyObject,
  decorateBody,
} from "./bodyFrame";
export type { AssetOptions, TextureImage, TextureOptions, TextureSize } from "./textures";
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
