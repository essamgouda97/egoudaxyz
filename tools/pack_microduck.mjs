#!/usr/bin/env node
// Pack the Microduck mesh for the website: same geometry, about half the download, and its
// outline edges precomputed so phones don't spend ~0.7 s finding them on every visit.
//
// Input: the exporter's microduck.bin (see export_microduck.py).
// Output: a gzip file the page unpacks with the browser's own DecompressionStream:
//   uint32 vertex count, uint32 triangle-index count, uint32 edge-index count, then three
//   blocks of 16-bit values stored as a low-byte plane followed by a high-byte plane:
//   positions (x, then y, then z; each the zigzag difference from the previous vertex),
//   triangle indices (zigzag distance below the highest index so far, 0 means a new vertex),
//   edge index pairs (sorted; zigzag gap from the previous pair's first index, then from the first).
// Vertices are reordered for locality with meshoptimizer (MIT), only here, never in the page.
//
// Run from the repository root (meshoptimizer is only needed for this tool):
//   npm install --no-save meshoptimizer@0.25
//   node tools/pack_microduck.mjs site/models/microduck.bin site/models/microduck.pack
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('usage: pack_microduck.mjs <microduck.bin> <microduck.pack>');
const THREE = await import(path.resolve('site/vendor/three/three.module.min.js'));
await MeshoptEncoder.ready;

const raw = fs.readFileSync(input), ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const [nv, nf] = new Uint32Array(ab, 0, 2);
const pos = new Int16Array(ab, 8, nv * 3), tri = new Uint16Array(ab, 8 + nv * 6, nf * 3);

// The page used to call EdgesGeometry(geometry, 45) itself; do exactly that here.
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3, true));
geo.setIndex(new THREE.BufferAttribute(tri, 1));
const edgePos = new THREE.EdgesGeometry(geo, 45).attributes.position.array;
// EdgesGeometry merges vertices at equal positions (4 decimals); map each end back to a vertex.
const P = geo.attributes.position, key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
const first = new Map();
for (let i = 0; i < nv; i++) { const k = key(P.getX(i), P.getY(i), P.getZ(i)); if (!first.has(k)) first.set(k, i); }
const edges = Array.from({ length: edgePos.length / 3 }, (_, i) => {
  const v = first.get(key(edgePos[i * 3], edgePos[i * 3 + 1], edgePos[i * 3 + 2]));
  if (v === undefined) throw new Error('edge end without a vertex');
  return v;
});

// Reorder triangles and vertices for locality (the indices compress far better).
const order = Uint32Array.from(tri);
const [remap, unique] = MeshoptEncoder.reorderMesh(order, true, true);
const outPos = new Int16Array(unique * 3);
for (let i = 0; i < nv; i++) if (remap[i] !== 0xffffffff) outPos.set(pos.subarray(i * 3, i * 3 + 3), remap[i] * 3);
const outEdges = edges.map((v) => remap[v]);
if (outEdges.some((v) => v === 0xffffffff)) throw new Error('an edge uses a vertex no triangle uses');

const zz = (d) => { const u = ((d << 1) ^ (d >> 31)) >>> 0; if (u > 0xffff) throw new Error(`value ${d} does not fit 16 bits`); return u; };
const planes = (vals) => { const b = Buffer.alloc(vals.length * 2); vals.forEach((v, i) => { b[i] = v & 255; b[vals.length + i] = v >> 8; }); return b; };
const posVals = [];
for (let c = 0; c < 3; c++) { let prev = 0; for (let i = 0; i < unique; i++) { const v = outPos[i * 3 + c]; posVals.push(zz(v - prev)); prev = v; } }
let high = 0;
const triVals = Array.from(order, (v) => { const d = zz(high - v); if (v === high) high++; return d; });
const pairs = [];
for (let i = 0; i < outEdges.length; i += 2) { const a = outEdges[i], b = outEdges[i + 1]; pairs.push(a < b ? [a, b] : [b, a]); }
pairs.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
let pa = 0; const edgeVals = [];
pairs.forEach(([a, b]) => { edgeVals.push(zz(a - pa), zz(b - a)); pa = a; });

const header = Buffer.from(new Uint32Array([unique, order.length, edgeVals.length]).buffer);
const packed = zlib.gzipSync(Buffer.concat([header, planes(posVals), planes(triVals), planes(edgeVals)]), { level: 9 });
fs.writeFileSync(output, packed);
console.log(`${unique} vertices, ${order.length / 3} triangles, ${pairs.length} edges: ${raw.length} -> ${packed.length} bytes`);
