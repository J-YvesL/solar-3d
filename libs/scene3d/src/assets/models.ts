import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { AssetOptions } from "./textureNames";

const ISS_MODEL_PATH = "/models/iss.glb";
/** The ISS model without meshopt and with data: images (apps/web/scripts/build-models.mjs). */
const ISS_SANDBOX_MODEL_PATH = "/models/iss-widget.glb";

/**
 * GLTFLoader, imported on first use: the site's first frame does not wait for it (doc 05,
 * boot sequence).
 */
async function createGltfLoader(): Promise<GLTFLoader> {
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  return new GLTFLoader();
}

/**
 * Loads the ISS GLB (doc 05, S24): the site asks for it in idle time or at the first focus
 * on Earth.
 * A missing or corrupt GLB logs a warning and returns an empty map;
 * the ISS then falls back to the S23 flat-color sphere.
 *
 * The GLB uses EXT_meshopt_compression (required) so we must configure
 * the MeshoptDecoder bundled with three.js — not a new dependency.
 */
export async function preloadModels({ baseUrl = "" }: AssetOptions = {}): Promise<
  Map<string, THREE.Group>
> {
  const loader = await createGltfLoader();

  try {
    const { MeshoptDecoder } = await import("three/examples/jsm/libs/meshopt_decoder.module.js");
    await (MeshoptDecoder as { ready: Promise<void> }).ready;
    loader.setMeshoptDecoder(MeshoptDecoder);
  } catch {
    console.warn("MeshoptDecoder unavailable; meshopt-compressed GLBs will not load");
  }

  return loadModels(loader, `${baseUrl}${ISS_MODEL_PATH}`);
}

/**
 * The same models for a sandboxed page whose CSP forbids WebAssembly and fetching blob: or
 * data: URLs — the MCP widget (doc 04). Loads iss-widget.glb, whose geometry is already
 * decoded and whose textures are data: URIs, and decodes those textures through <img>
 * (img-src data:) instead of fetch + createImageBitmap. No meshopt decoder is bundled.
 */
export async function preloadSandboxedModels({ baseUrl = "" }: AssetOptions = {}): Promise<
  Map<string, THREE.Group>
> {
  const loader = await createGltfLoader();
  loader.register((parser) => {
    const textureLoader = new THREE.TextureLoader(parser.options.manager);
    textureLoader.setCrossOrigin(parser.options.crossOrigin);
    parser.textureLoader = textureLoader;
    // A plugin needs a name; this one only swaps the texture loader, it hooks nothing.
    return { name: "solar3d_img_textures", beforeRoot: () => null };
  });
  return loadModels(loader, `${baseUrl}${ISS_SANDBOX_MODEL_PATH}`);
}

/** Loads the ISS GLB; a missing or corrupt file logs a warning and yields an empty map. */
async function loadModels(loader: GLTFLoader, url: string): Promise<Map<string, THREE.Group>> {
  try {
    const gltf = await loader.loadAsync(url);
    return new Map([["iss", gltf.scene]]);
  } catch {
    console.warn(`model missing or failed to load: ${url}`);
    return new Map();
  }
}
