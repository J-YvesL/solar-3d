// @solar/shared/three — scene building blocks shared by the site (SceneManager) and the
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
export type { AssetOptions } from "./textures";
export { preloadTextures } from "./textures";
export { preloadModels } from "./models";
