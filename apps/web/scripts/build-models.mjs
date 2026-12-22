// Builds the two ISS models from the committed original assets-src/models/iss.glb (doc 08):
// public/models/iss.glb for the site and public/models/iss-widget.glb for the MCP widget.
// Both are simplified the same way (steps 1–3 below); the site's keeps the meshopt
// compression (decoded by WebAssembly, allowed by the site's CSP), the widget's does not.
//
// The widget runs in a sandboxed iframe whose CSP forbids WebAssembly and fetching blob: or
// data: URLs, so it cannot load iss.glb as the site does: its geometry is meshopt-compressed
// (EXT_meshopt_compression, decoded by a WebAssembly module) and its textures are embedded
// images that GLTFLoader fetches through blob: URLs. Cloudflare does not compress
// model/gltf-binary either, so the file must also be small on its own (target ≤ 1 MiB).
//
// Here, under Node (gltf-transform + meshoptimizer):
//  1. decode the meshopt buffers;
//  2. drop the normals — the model is hard-edged, so per-face normals split every vertex and
//     block simplification; GLTFLoader then renders the meshes with flat shading, which
//     gives the same faceted look;
//  3. weld and simplify (meshoptimizer, permissive across UV seams), then re-quantize;
//  4. site: re-encode with EXT_meshopt_compression and write iss.glb;
//  5. widget: turn every embedded image into a data: URI, which the widget loads as <img>
//     (img-src data:), and write a plain GLB with no compression extension.
//
// Usage: node scripts/build-models.mjs — run by the site's `dev` and `build` and by
// `build:widget`; skipped while both outputs are newer than the source and this script.
// The outputs are gitignored.

import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, quantize, simplify, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const SOURCE = fileURLToPath(new URL("../assets-src/models/iss.glb", import.meta.url));
const SITE_OUTPUT = fileURLToPath(new URL("../public/models/iss.glb", import.meta.url));
const OUTPUT = fileURLToPath(new URL("../public/models/iss-widget.glb", import.meta.url));
const SELF = fileURLToPath(import.meta.url);

/** Fraction of the triangles kept, and the maximum error relative to the model's extent. */
const SIMPLIFY_RATIO = 0.15;
const SIMPLIFY_ERROR = 0.01;
const MAX_BYTES = 1024 * 1024;
/** Budget of the site's model (doc 08). */
const SITE_MAX_BYTES = 600 * 1024;

const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

const mtime = (path) => {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return -1;
  }
};

if (Math.min(mtime(OUTPUT), mtime(SITE_OUTPUT)) > Math.max(mtime(SOURCE), mtime(SELF))) {
  console.log("build-models: iss.glb and iss-widget.glb are up to date");
  process.exit(0);
}

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

// gltf-transform calls simplify() without these flags: Permissive lets edges collapse across
// UV seams (the model has many), Prune drops the small disconnected parts that vanish anyway.
const simplifier = Object.create(MeshoptSimplifier);
simplifier.simplify = (indices, positions, stride, target, error, flags = []) =>
  MeshoptSimplifier.simplify(indices, positions, stride, target, error, [
    ...flags,
    "Permissive",
    "Prune",
  ]);

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(SOURCE);
for (const extension of doc.getRoot().listExtensionsUsed()) {
  if (extension.extensionName === "EXT_meshopt_compression") extension.dispose();
}
for (const mesh of doc.getRoot().listMeshes()) {
  for (const primitive of mesh.listPrimitives()) primitive.getAttribute("NORMAL")?.dispose();
}
await doc.transform(
  weld(),
  simplify({ simplifier, ratio: SIMPLIFY_RATIO, error: SIMPLIFY_ERROR }),
  dedup(),
  prune(),
  quantize(),
);

// Widget bytes first (no compression extension), then the site's meshopt-compressed model.
const widgetBytes = await io.writeBinary(doc);
await doc.transform(meshopt({ encoder: MeshoptEncoder }));
const siteGlb = await io.writeBinary(doc);
if (siteGlb.length > SITE_MAX_BYTES) {
  throw new Error(`iss.glb is ${siteGlb.length} bytes, over the ${SITE_MAX_BYTES}-byte budget`);
}
// The folder holds only gitignored files, so a fresh clone does not have it.
mkdirSync(new URL("../public/models/", import.meta.url), { recursive: true });
writeFileSync(SITE_OUTPUT, siteGlb);
console.log(`build-models: iss.glb written (${(siteGlb.length / 1024).toFixed(0)} KiB)`);

/** Splits a GLB into its JSON document and its binary chunk. */
function readGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("not a GLB file");
  let offset = 12;
  let json;
  let bin;
  while (offset < bytes.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const chunk = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === JSON_CHUNK) json = JSON.parse(new TextDecoder().decode(chunk));
    if (type === BIN_CHUNK) bin = chunk;
    offset += 8 + length;
  }
  if (json === undefined || bin === undefined) throw new Error("GLB without JSON or BIN chunk");
  return { json, bin };
}

/** Assembles a GLB from a JSON document and a binary chunk (both 4-byte aligned). */
function writeGlb(json, bin) {
  const pad = (n) => (4 - (n % 4)) % 4;
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = jsonBytes.length + pad(jsonBytes.length);
  const binLength = bin.length + pad(bin.length);
  const total = 12 + 8 + jsonLength + 8 + binLength;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, JSON_CHUNK, true);
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonLength); // JSON padding: spaces
  view.setUint32(20 + jsonLength, binLength, true);
  view.setUint32(24 + jsonLength, BIN_CHUNK, true);
  out.set(bin, 28 + jsonLength); // BIN padding: zeros (already)
  return out;
}

// Images become data: URIs; the remaining buffer views are packed into a new binary chunk.
const { json, bin } = readGlb(widgetBytes);
const imageViews = new Set();
for (const image of json.images ?? []) {
  if (image.bufferView === undefined) continue;
  const bv = json.bufferViews[image.bufferView];
  const bytes = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
  image.uri = `data:${image.mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
  imageViews.add(image.bufferView);
  delete image.bufferView;
  delete image.mimeType;
}

const parts = [];
let length = 0;
const newIndex = new Map();
const bufferViews = [];
json.bufferViews.forEach((bv, index) => {
  if (imageViews.has(index)) return;
  const bytes = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
  const padding = (4 - (length % 4)) % 4;
  if (padding > 0) parts.push(new Uint8Array(padding));
  length += padding;
  parts.push(bytes);
  newIndex.set(index, bufferViews.length);
  bufferViews.push({ ...bv, buffer: 0, byteOffset: length });
  length += bytes.length;
});
for (const accessor of json.accessors ?? []) {
  if (accessor.bufferView === undefined) continue;
  const mapped = newIndex.get(accessor.bufferView);
  if (mapped === undefined)
    throw new Error(`buffer view ${accessor.bufferView} dropped but still used`);
  accessor.bufferView = mapped;
}

const newBin = new Uint8Array(length);
let offset = 0;
for (const part of parts) {
  newBin.set(part, offset);
  offset += part.length;
}
json.bufferViews = bufferViews;
json.buffers = [{ byteLength: newBin.length }];

const glb = writeGlb(json, newBin);
if (glb.length > MAX_BYTES) {
  throw new Error(`iss-widget.glb is ${glb.length} bytes, over the ${MAX_BYTES}-byte budget`);
}
writeFileSync(OUTPUT, glb);
console.log(`build-models: iss-widget.glb written (${(glb.length / 1024).toFixed(0)} KiB)`);
