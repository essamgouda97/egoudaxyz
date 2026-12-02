#!/usr/bin/env python3
"""Export the Microduck robot as one light mesh for the website.

Loads the MuJoCo model, poses it at its first keyframe (or the default pose), merges every
visual mesh in world space, simplifies it by vertex clustering, and writes a tiny binary:
uint32 vertex count, uint32 triangle count, int16 xyz (Y up, height 1, centred, x/32767),
uint16 indices (the simplified mesh stays under 65,536 vertices). Model and meshes: Pollen Robotics, CC BY-NC-SA (non-commercial, credited on the site).

Run on the home server with the microduck lab venv:
  ~/workspace/microduck/labs/laundry/.venv/bin/python tools/export_microduck.py \
      ~/workspace/microduck/robot/learning/src/mjlab_microduck/robot/microduck/scene.xml \
      site/models/microduck.bin [cells]
"""
import struct, sys
import mujoco
import numpy as np

xml, out = sys.argv[1], sys.argv[2]
cells = int(sys.argv[3]) if len(sys.argv) > 3 else 160
m = mujoco.MjModel.from_xml_path(xml)
d = mujoco.MjData(m)
if m.nkey:
    mujoco.mj_resetDataKeyframe(m, d, 0)
mujoco.mj_forward(m, d)

mesh_geoms = [g for g in range(m.ngeom) if m.geom_type[g] == mujoco.mjtGeom.mjGEOM_MESH]
groups = sorted({int(m.geom_group[g]) for g in mesh_geoms})
# Prefer the visual group when visual and collision meshes are separate.
visual = [g for g in mesh_geoms if m.geom_group[g] in (groups[0],)] if len(groups) > 1 else mesh_geoms
V, F, off = [], [], 0
for g in visual:
    i = m.geom_dataid[g]
    va, vn, fa, fn = m.mesh_vertadr[i], m.mesh_vertnum[i], m.mesh_faceadr[i], m.mesh_facenum[i]
    verts = m.mesh_vert[va:va + vn] @ d.geom_xmat[g].reshape(3, 3).T + d.geom_xpos[g]
    V.append(verts); F.append(m.mesh_face[fa:fa + fn] + off); off += vn
V, F = np.vstack(V), np.vstack(F)
print(f"groups {groups}, using {len(visual)} meshes: {len(V)} vertices, {len(F)} triangles")

# Z-up (MuJoCo) to Y-up (three.js), then centre and scale to height 1.
V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], axis=1)
lo, hi = V.min(0), V.max(0)
V = (V - (lo + hi) / 2) / (hi[1] - lo[1])

# Vertex clustering: snap to a grid, merge, drop collapsed and duplicate triangles.
cell = 1.0 / cells
keys = np.floor(V / cell).astype(np.int64)
uniq, inverse = np.unique(keys, axis=0, return_inverse=True)
inverse = inverse.reshape(-1)
sums = np.zeros((len(uniq), 3)); np.add.at(sums, inverse, V)
counts = np.bincount(inverse, minlength=len(uniq))[:, None]
NV = (sums / counts).astype(np.float32)
NF = inverse[F]
NF = NF[(NF[:, 0] != NF[:, 1]) & (NF[:, 1] != NF[:, 2]) & (NF[:, 0] != NF[:, 2])]
_, keep = np.unique(np.sort(NF, axis=1), axis=0, return_index=True)
NF = NF[np.sort(keep)]
assert len(NV) < 65536 and np.abs(NV).max() <= 1
QV = np.round(NV * 32767).astype(np.int16)
with open(out, "wb") as f:
    f.write(struct.pack("<II", len(QV), len(NF)))
    f.write(QV.tobytes()); f.write(NF.astype(np.uint16).tobytes())
print(f"wrote {out}: {len(QV)} vertices, {len(NF)} triangles, {(8 + QV.nbytes + NF.size * 2) / 1024:.0f} KB")
