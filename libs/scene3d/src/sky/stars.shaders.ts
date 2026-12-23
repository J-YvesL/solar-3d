// GLSL of the stars (sky.ts), with the settings that only the shaders read.

/** Narrowest star in device px: below it a star jumps from pixel to pixel as the view turns. */
const MIN_STAR_PIXELS = 2.5;

export const STAR_VERTEX = /* glsl */ `
attribute float size;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vDiameter;
void main() {
  vColor = color;
  vDiameter = max(size * uPixelRatio, ${MIN_STAR_PIXELS.toFixed(2)});
  gl_PointSize = vDiameter + 1.0; // room for the soft edge
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position.z = gl_Position.w * 0.999999;
}
`;

// A soft disc. Its alpha is applied to the linear color, so that the site (blending before
// the sRGB conversion) and the widget (after it) draw the same edge on a black sky.
export const STAR_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vDiameter;
void main() {
  float d = length(gl_PointCoord - 0.5) * (vDiameter + 1.0);
  float alpha = 1.0 - smoothstep(vDiameter * 0.5 - 0.9, vDiameter * 0.5 + 0.5, d);
  gl_FragColor = vec4(vColor * alpha, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
