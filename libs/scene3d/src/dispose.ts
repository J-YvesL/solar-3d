import * as THREE from "three";

/**
 * Frees the GPU resources under `root`: every mesh's and point cloud's geometry, its
 * materials and the textures they hold (GLB maps, body maps). Shared by the site's
 * `SceneManager` and the widget's `BodyView`; textures held elsewhere (a shader uniform,
 * a texture slot) are released by their owner.
 */
export function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Points)) return;
    obj.geometry.dispose();
    const materials: THREE.Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of materials) {
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
      m.dispose();
    }
  });
}
