import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createEarthClouds } from "./earthClouds";

describe("createEarthClouds", () => {
  // The animation patches chunks of three's shader by name: an upgrade renaming one of them
  // would silently bring the still layer back.
  it("patches the standard shader and follows the clock", () => {
    const clock = { seconds: 0 };
    const texture = new THREE.Texture();
    const clouds = createEarthClouds(1, texture, clock);
    const shader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    const material = clouds.material as THREE.MeshStandardMaterial;
    material.onBeforeCompile(
      shader as Parameters<THREE.Material["onBeforeCompile"]>[0],
      {} as THREE.WebGLRenderer,
    );
    clock.seconds = 12;

    expect(shader.vertexShader).toContain("vCloudDir = position;");
    expect(shader.fragmentShader).toContain("float cloudCover()");
    expect(shader.fragmentShader).toContain("diffuseColor.a *= cloudCover();");
    expect(shader.uniforms["uTime"]?.value).toBe(12);
    expect(texture.wrapS).toBe(THREE.RepeatWrapping);
  });
});
