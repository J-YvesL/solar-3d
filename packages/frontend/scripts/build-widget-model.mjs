// Builds public/models/iss-widget.glb from the committed iss.glb (doc 08), for the MCP widget.
//
// The widget runs in a sandboxed iframe whose CSP forbids WebAssembly and fetching blob: or
// data: URLs, so it cannot load iss.glb as the site does: its geometry is meshopt-compressed
// (EXT_meshopt_compression, decoded by a WebAssembly module) and its textures are embedded
// images that GLTFLoader fetches through blob: URLs. This script decodes the meshopt buffers
// here, under Node, and turns every embedded image into a data: URI, which the widget loads
// as <img> (img-src data:). Same meshes, materials and textures; larger file (no meshopt).
//
// Usage: node scripts/build-widget-model.mjs — run by `build:widget`; skipped while the
// output is newer than iss.glb. The output is gitignored.

import { readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const SOURCE = fileURLToPath(new URL("../public/models/iss.glb", import.meta.url));
const OUTPUT = fileURLToPath(new URL("../public/models/iss-widget.glb", import.meta.url));
const MESHOPT = "EXT_meshopt_compression";
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

const mtime = (path) => {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return -1;
  }
};

if (mtime(OUTPUT) > mtime(SOURCE)) {
  console.log("build-widget-model: iss-widget.glb is up to date");
  process.exit(0);
}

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

await MeshoptDecoder.ready;
const { json, bin } = readGlb(new Uint8Array(readFileSync(SOURCE)));

// Images become data: URIs; their buffer views are dropped.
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

// Every other buffer view lands, decoded, in one new binary buffer.
const parts = [];
let length = 0;
const newIndex = new Map();
const bufferViews = [];
json.bufferViews.forEach((bv, index) => {
  if (imageViews.has(index)) return;
  const ext = bv.extensions?.[MESHOPT];
  let bytes;
  if (ext !== undefined) {
    const source = bin.subarray(ext.byteOffset ?? 0, (ext.byteOffset ?? 0) + ext.byteLength);
    bytes = new Uint8Array(ext.count * ext.byteStride);
    MeshoptDecoder.decodeGltfBuffer(bytes, ext.count, ext.byteStride, source, ext.mode, ext.filter);
  } else {
    bytes = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
  }
  const padding = (4 - (length % 4)) % 4;
  if (padding > 0) parts.push(new Uint8Array(padding));
  length += padding;
  const view = { buffer: 0, byteOffset: length, byteLength: bytes.length };
  if (bv.byteStride !== undefined) view.byteStride = bv.byteStride;
  if (bv.target !== undefined) view.target = bv.target;
  if (bv.name !== undefined) view.name = bv.name;
  parts.push(bytes);
  length += bytes.length;
  newIndex.set(index, bufferViews.length);
  bufferViews.push(view);
});

const remap = (index) => {
  const mapped = newIndex.get(index);
  if (mapped === undefined) throw new Error(`buffer view ${index} dropped but still used`);
  return mapped;
};
for (const accessor of json.accessors ?? []) {
  if (accessor.bufferView !== undefined) accessor.bufferView = remap(accessor.bufferView);
  if (accessor.sparse !== undefined) {
    accessor.sparse.indices.bufferView = remap(accessor.sparse.indices.bufferView);
    accessor.sparse.values.bufferView = remap(accessor.sparse.values.bufferView);
  }
}

const newBin = new Uint8Array(length);
let offset = 0;
for (const part of parts) {
  newBin.set(part, offset);
  offset += part.length;
}
json.bufferViews = bufferViews;
json.buffers = [{ byteLength: newBin.length }];
const keep = (list) => list?.filter((name) => name !== MESHOPT);
json.extensionsUsed = keep(json.extensionsUsed);
json.extensionsRequired = keep(json.extensionsRequired);
if (json.extensionsRequired?.length === 0) delete json.extensionsRequired;

const glb = writeGlb(json, newBin);
writeFileSync(OUTPUT, glb);
console.log(`build-widget-model: iss-widget.glb written (${(glb.length / 1048576).toFixed(1)} MiB)`);
