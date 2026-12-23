import type * as THREE from "three";
import {
  TEXTURE_NAMES,
  loadTextureImage,
  preloadModels,
  setTextureImage,
  textureNamesFor,
  type TextureImage,
  type TextureSize,
} from "@solar/scene3d";

/** Maps only seen up close, after a focus: loaded straight at 2k, after the boot maps. */
const DEFERRED_TEXTURES: ReadonlySet<string> = new Set([
  "moon",
  "charon",
  "earth-night",
  "earth-clouds",
]);
/** Background 2k loads run this many at a time, so a focus request is never queued long. */
const BACKGROUND_CONCURRENCY = 2;
/** Upper bound of the wait for an idle period before a background step runs anyway. */
const IDLE_TIMEOUT_MS = 2000;

/** Runs `task` when the main thread is idle (setTimeout where requestIdleCallback is missing). */
function whenIdle(task: () => void): void {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(task, { timeout: IDLE_TIMEOUT_MS });
  } else {
    setTimeout(task, 0);
  }
}

/**
 * The site's progressive asset loading (doc 05, "Boot sequence"). The scene is built
 * before any image, on placeholder textures in each body's flat color; then:
 * 1. the 1k maps of the boot set (all but `DEFERRED_TEXTURES`), in parallel;
 * 2. in idle time, the ISS model, then every map at 2k, a few at a time;
 * 3. on a focus, the 2k maps of the body and its moons first (and the ISS model for Earth).
 * Images are decoded off the main thread (ImageBitmap) and swapped into their texture slot
 * one per animation frame, each uploaded to the GPU right away, so no frame pays for
 * several uploads; a missing file keeps the previous image.
 */
export class AssetStreamer {
  private readonly loaded = new Map<string, TextureSize>();
  private readonly pending = new Map<string, Promise<void>>();
  private modelRequest: Promise<void> | null = null;
  /** Image swaps waiting for their frame, applied one per animation frame. */
  private readonly swaps: (() => void)[] = [];
  private swapFrame: number | null = null;
  private disposed = false;

  /**
   * @param upload sends a texture to the GPU now (`renderer.initTexture`), not at its first draw
   */
  constructor(
    private readonly textures: Map<string, THREE.Texture>,
    private readonly upload: (texture: THREE.Texture) => void,
    private readonly onIssModel: (model: THREE.Group) => void,
    private readonly childrenOf: (bodyId: string) => readonly string[],
  ) {}

  /** Starts the boot loads and the background queue. */
  start(): void {
    const boot = TEXTURE_NAMES.filter((name) => !DEFERRED_TEXTURES.has(name));
    void Promise.all(boot.map((name) => this.load(name, "1k"))).then(() =>
      whenIdle(() => void this.loadIssModel().then(() => this.backgroundUpgrade())),
    );
  }

  /** Loads first what a focus on `bodyId` shows up close. */
  prioritize(bodyId: string): void {
    const bodies = [bodyId, ...this.childrenOf(bodyId)];
    for (const id of bodies) for (const name of textureNamesFor(id)) void this.load(name, "2k");
    if (bodies.includes("iss")) void this.loadIssModel();
  }

  /** Stops applying results (the scene is being disposed). */
  dispose(): void {
    this.disposed = true;
    if (this.swapFrame !== null) cancelAnimationFrame(this.swapFrame);
    this.swaps.length = 0;
  }

  private loadIssModel(): Promise<void> {
    this.modelRequest ??= preloadModels().then((models) => {
      const iss = models.get("iss");
      if (!this.disposed && iss !== undefined) this.onIssModel(iss);
    });
    return this.modelRequest;
  }

  /** Every map at 2k, `BACKGROUND_CONCURRENCY` at a time, each started in idle time. */
  private async backgroundUpgrade(): Promise<void> {
    const queue = [...TEXTURE_NAMES];
    const worker = async (): Promise<void> => {
      for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
        if (this.disposed) return;
        await new Promise<void>((resolve) => whenIdle(resolve));
        await this.load(name, "2k");
      }
    };
    await Promise.all(Array.from({ length: BACKGROUND_CONCURRENCY }, worker));
  }

  /** Loads `name` at `size` unless that size (or better) is loaded or on its way. */
  private load(name: string, size: TextureSize): Promise<void> {
    if (this.loaded.get(name) === "2k" || this.loaded.get(name) === size) return Promise.resolve();
    const key = `${name}@${size}`;
    const inFlight = this.pending.get(key);
    if (inFlight !== undefined) return inFlight;
    const texture = this.textures.get(name);
    if (texture === undefined) return Promise.resolve();
    const request = loadTextureImage(name, { size })
      .then((image) =>
        image === null ? undefined : this.nextFrame(() => this.swap(name, size, texture, image)),
      )
      .finally(() => this.pending.delete(key));
    this.pending.set(key, request);
    return request;
  }

  /** Puts a decoded image in its slot and on the GPU; a late 1k never replaces a 2k. */
  private swap(name: string, size: TextureSize, texture: THREE.Texture, image: TextureImage): void {
    if (this.loaded.get(name) === "2k") return;
    setTextureImage(texture, image);
    this.upload(texture);
    this.loaded.set(name, size);
  }

  /** Runs `task` in a later animation frame, one task per frame; resolves once it ran. */
  private nextFrame(task: () => void): Promise<void> {
    return new Promise((resolve) => {
      this.swaps.push(() => {
        task();
        resolve();
      });
      this.scheduleSwap();
    });
  }

  private scheduleSwap(): void {
    if (this.swapFrame !== null || this.disposed) return;
    this.swapFrame = requestAnimationFrame(() => {
      this.swapFrame = null;
      this.swaps.shift()?.();
      if (this.swaps.length > 0) this.scheduleSwap();
    });
  }
}
