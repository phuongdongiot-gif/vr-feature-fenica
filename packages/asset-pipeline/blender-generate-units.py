"""
Blender 5.x headless generator for Fenica unfurnished 3D cutaway apartment shells.

Generates 6 clean, furniture-free architectural apartment models matching Fenica's official layouts:
  - unit-1pn.glb       (1 PN, 43.09 m², 7.6m x 5.7m)
  - unit-1pn-plus.glb  (1 PN+, 49.46 m², 8.5m x 5.8m)
  - unit-1pn-goc.glb   (1 PN+ góc, 50.48 m², 8.4m x 6.0m)
  - unit-2pn.glb       (2 PN, 66.06 m², 9.0m x 7.35m)
  - unit-2pn-v2.glb    (2 PN loại 2, 66.31 m², 9.0m x 7.35m)
  - unit-3pn.glb       (3 PN, 98.89 m², 11.5m x 8.6m — Tầng 22 B22.09)

Each model is built in metric scale (meters, centered on X/Y, floor top at Z=0 in Blender -> Y=0 in glTF)
with:
  - Structural slab + distinct architectural floor zones (light marble living/kitchen,
    warm oak parquet bedrooms, matte charcoal tile WC & loggia)
  - Exterior shear walls & interior partition walls (cutaway height 2.65m) with crisp dark-slate top caps
  - Recessed doorways with timber frames + subtle open architectural door leaves (zero loose furniture)
  - Aluminum-framed exterior windows, glass balcony sliding doors, and dark-metal/glass loggia railings
  - MEP technical shafts & clean window sills
"""

import argparse
import math
import os
import sys

import bmesh
import bpy
import mathutils

WALL_H = 2.25
SLAB_H = 0.20
CAP_H = 0.038
EXT_T = 0.18
INT_T = 0.11
DOOR_H = 1.96
WIN_SILL = 0.72
WIN_TOP = 2.04
BALC_RAIL_H = 1.05


def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--out-dir", required=True)
    p.add_argument("--preview-dir", default="")
    return p.parse_args(argv)


def hex_to_linear(hex_str):
    c = hex_str.lstrip("#")
    return tuple((int(c[i : i + 2], 16) / 255.0) ** 2.2 for i in (0, 2, 4))


def make_mat(name, hex_color, roughness=0.65, metallic=0.0, alpha=1.0, emission_hex=None, emission_strength=0.0):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = True
    rgba = (*hex_to_linear(hex_color), alpha)
    mat.diffuse_color = rgba
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 0.99:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
    if emission_hex and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*hex_to_linear(emission_hex), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_materials():
    return {
        "slab": make_mat("Fenica_Slab", "#263140", roughness=0.72, metallic=0.05),
        "wall_ext": make_mat("Fenica_Wall_Ext", "#e7e4dd", roughness=0.74),
        "wall_int": make_mat("Fenica_Wall_Int", "#f3f1ec", roughness=0.78),
        "wall_cap": make_mat("Fenica_Wall_Cap", "#3a4554", roughness=0.62, metallic=0.05),
        "floor_living": make_mat("Fenica_Floor_Marble", "#dde1e6", roughness=0.38, metallic=0.02),
        "floor_bed": make_mat("Fenica_Floor_Wood", "#c9a579", roughness=0.52, metallic=0.0),
        "floor_wet": make_mat("Fenica_Floor_Tile", "#646c75", roughness=0.58, metallic=0.02),
        "door_frame": make_mat("Fenica_Door_Frame", "#5c4632", roughness=0.55),
        "door_leaf": make_mat("Fenica_Door_Leaf", "#8c6d4e", roughness=0.48),
        "alu_frame": make_mat("Fenica_Alu_Frame", "#2a313b", roughness=0.35, metallic=0.55),
        "glass": make_mat("Fenica_Glass", "#8dc2dc", roughness=0.10, metallic=0.12, alpha=0.38),
        "shaft": make_mat("Fenica_MEP_Shaft", "#475261", roughness=0.70),
        "trim_gold": make_mat("Fenica_Accent_Trim", "#d4ae6f", roughness=0.32, metallic=0.65),
    }


def add_box(bm, mat_idx, x0, y0, z0, x1, y1, z1):
    if x1 <= x0 + 1e-4 or y1 <= y0 + 1e-4 or z1 <= z0 + 1e-4:
        return
    cx = (x0 + x1) * 0.5
    cy = (y0 + y1) * 0.5
    cz = (z0 + z1) * 0.5
    sx = x1 - x0
    sy = y1 - y0
    sz = z1 - z0
    mat = (
        mathutils.Matrix.Translation((cx, cy, cz))
        @ mathutils.Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = set(res["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def add_rotated_box(bm, mat_idx, pivot_xy, length, thickness, z0, z1, angle_rad):
    """Creates a thin vertical panel (e.g. half-open door leaf) pivoted at pivot_xy."""
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    rot = mathutils.Matrix.Rotation(angle_rad, 4, "Z")
    # Local box extends from x=0..length, y=-thickness/2..+thickness/2, z=z0..z1
    for v in verts:
        lx = (v.co.x + 0.5) * length
        ly = v.co.y * thickness
        lz = z0 + (v.co.z + 0.5) * (z1 - z0)
        p = rot @ mathutils.Vector((lx, ly, 0.0))
        v.co = mathutils.Vector((pivot_xy[0] + p.x, pivot_xy[1] + p.y, lz))
    vset = set(verts)
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx


class UnitBuilder:
    def __init__(self, name, width, depth, mats):
        self.name = name
        self.w = width
        self.d = depth
        self.mats = mats
        self.mat_list = list(mats.values())
        self.mat_idx = {k: i for i, k in enumerate(mats.keys())}
        self.bm = bmesh.new()

        # Structural base slab slightly inset on Z: [-SLAB_H .. -0.015]
        self.box("slab", 0.0, 0.0, -SLAB_H, width, depth, -0.012)
        # Subtle gold architectural plinth line along bottom edge
        self.box("trim_gold", -0.01, -0.01, -SLAB_H, width + 0.01, 0.025, -SLAB_H + 0.025)
        self.box("trim_gold", -0.01, depth - 0.015, -SLAB_H, width + 0.01, depth + 0.01, -SLAB_H + 0.025)
        self.box("trim_gold", -0.01, -0.01, -SLAB_H, 0.025, depth + 0.01, -SLAB_H + 0.025)
        self.box("trim_gold", width - 0.015, -0.01, -SLAB_H, width + 0.01, depth + 0.01, -SLAB_H + 0.025)

    def box(self, mat_key, x0, y0, z0, x1, y1, z1):
        add_box(self.bm, self.mat_idx[mat_key], x0, y0, z0, x1, y1, z1)

    def floor_zone(self, mat_key, x0, y0, x1, y1, z_top=0.0):
        # Slight material-tier elevation prevents any seam z-fighting between adjacent zones
        tier_z = 0.004 if mat_key == "floor_bed" else (-0.006 if mat_key == "floor_wet" else 0.0)
        zt = z_top if z_top != 0.0 else tier_z
        self.box(mat_key, x0, y0, -0.012, x1, y1, zt)
        # Subtle scored tile seams for crisp architectural readability
        if mat_key == "floor_living":
            step = 0.80
            x = x0 + step
            while x < x1 - 0.1:
                self.box("slab", x - 0.004, y0, zt - 0.002, x + 0.004, y1, zt + 0.001)
                x += step
            y = y0 + step
            while y < y1 - 0.1:
                self.box("slab", x0, y - 0.004, zt - 0.002, x1, y + 0.004, zt + 0.001)
                y += step
        elif mat_key == "floor_wet":
            step = 0.50
            x = x0 + step
            while x < x1 - 0.08:
                self.box("slab", x - 0.004, y0, zt - 0.002, x + 0.004, y1, zt + 0.001)
                x += step
            y = y0 + step
            while y < y1 - 0.08:
                self.box("slab", x0, y - 0.004, zt - 0.002, x1, y + 0.004, zt + 0.001)
                y += step

    def wall(self, x0, y0, x1, y1, thickness=INT_T, mat_key="wall_int", openings=None, height=WALL_H):
        """
        Adds an axis-aligned wall from (x0,y0) to (x1,y1) with optional openings:
          opening = (kind, start_dist, end_dist, extra)
            kind: 'door' | 'window' | 'slider' | 'arch'
            extra (for 'door'): swing_angle_deg (e.g. 42 or -42)
        """
        dx = x1 - x0
        dy = y1 - y0
        horizontal = abs(dx) >= abs(dy)
        length = abs(dx) if horizontal else abs(dy)
        if length < 1e-4:
            return
        if horizontal and x1 < x0:
            x0, x1 = x1, x0
        if not horizontal and y1 < y0:
            y0, y1 = y1, y0

        ops = sorted(openings or [], key=lambda o: o[1])
        ht = thickness * 0.5

        def seg_box(mk, s0, s1, z0, z1, t_override=None):
            h_t = (t_override or thickness) * 0.5
            if horizontal:
                self.box(mk, x0 + s0, y0 - h_t, z0, x0 + s1, y0 + h_t, z1)
            else:
                self.box(mk, x0 - h_t, y0 + s0, z0, x0 + h_t, y0 + s1, z1)

        cursor = 0.0
        for op in ops:
            kind, s0, s1 = op[0], max(0.0, op[1]), min(length, op[2])
            extra = op[3] if len(op) > 3 else 38.0
            if s0 > cursor + 0.01:
                seg_box(mat_key, cursor, s0, 0.0, height - CAP_H)
                seg_box("wall_cap", cursor, s0, height - CAP_H, height)

            if kind == "door":
                # Lintel above door
                seg_box(mat_key, s0, s1, DOOR_H, height - CAP_H)
                seg_box("wall_cap", s0, s1, height - CAP_H, height)
                # Timber door jambs & header
                ft = 0.045
                seg_box("door_frame", s0, s0 + ft, 0.0, DOOR_H, thickness + 0.025)
                seg_box("door_frame", s1 - ft, s1, 0.0, DOOR_H, thickness + 0.025)
                seg_box("door_frame", s0, s1, DOOR_H - ft, DOOR_H, thickness + 0.025)
                # Subtle half-open architectural door leaf (40 deg)
                leaf_w = max(0.3, (s1 - s0) - 2 * ft)
                base_ang = 0.0 if horizontal else math.pi * 0.5
                ang = base_ang + math.radians(extra)
                px = (x0 + s0 + ft) if horizontal else x0
                py = y0 if horizontal else (y0 + s0 + ft)
                add_rotated_box(self.bm, self.mat_idx["door_leaf"], (px, py), leaf_w, 0.04, 0.01, DOOR_H - ft - 0.01, ang)

            elif kind == "window":
                # Sill wall below & lintel above
                seg_box(mat_key, s0, s1, 0.0, WIN_SILL)
                seg_box(mat_key, s0, s1, WIN_TOP, height - CAP_H)
                seg_box("wall_cap", s0, s1, height - CAP_H, height)
                # Aluminum perimeter frame + center mullion + tinted glass
                ft = 0.05
                seg_box("alu_frame", s0, s1, WIN_SILL, WIN_SILL + ft, thickness * 0.72)
                seg_box("alu_frame", s0, s1, WIN_TOP - ft, WIN_TOP, thickness * 0.72)
                seg_box("alu_frame", s0, s0 + ft, WIN_SILL, WIN_TOP, thickness * 0.72)
                seg_box("alu_frame", s1 - ft, s1, WIN_SILL, WIN_TOP, thickness * 0.72)
                mid = (s0 + s1) * 0.5
                seg_box("alu_frame", mid - 0.02, mid + 0.02, WIN_SILL, WIN_TOP, thickness * 0.6)
                seg_box("glass", s0 + ft, s1 - ft, WIN_SILL + ft, WIN_TOP - ft, 0.025)

            elif kind == "slider":
                # Full-height balcony sliding glass door
                seg_box(mat_key, s0, s1, WIN_TOP, height - CAP_H)
                seg_box("wall_cap", s0, s1, height - CAP_H, height)
                ft = 0.05
                seg_box("alu_frame", s0, s1, 0.0, ft, thickness * 0.78)
                seg_box("alu_frame", s0, s1, WIN_TOP - ft, WIN_TOP, thickness * 0.78)
                seg_box("alu_frame", s0, s0 + ft, 0.0, WIN_TOP, thickness * 0.78)
                seg_box("alu_frame", s1 - ft, s1, 0.0, WIN_TOP, thickness * 0.78)
                mid = (s0 + s1) * 0.5
                seg_box("alu_frame", mid - 0.025, mid + 0.025, 0.0, WIN_TOP, thickness * 0.65)
                seg_box("glass", s0 + ft, s1 - ft, ft, WIN_TOP - ft, 0.025)

            elif kind == "arch":
                # Open cased passage (lintel only)
                seg_box(mat_key, s0, s1, DOOR_H + 0.12, height - CAP_H)
                seg_box("wall_cap", s0, s1, height - CAP_H, height)

            cursor = max(cursor, s1)

        if cursor < length - 0.01:
            seg_box(mat_key, cursor, length, 0.0, height - CAP_H)
            seg_box("wall_cap", cursor, length, height - CAP_H, height)

    def railing(self, x0, y0, x1, y1, louvre=False):
        dx = x1 - x0
        dy = y1 - y0
        horizontal = abs(dx) >= abs(dy)
        length = abs(dx) if horizontal else abs(dy)
        if horizontal and x1 < x0:
            x0, x1 = x1, x0
        if not horizontal and y1 < y0:
            y0, y1 = y1, y0

        def rbox(mk, s0, s1, z0, z1, t):
            ht = t * 0.5
            if horizontal:
                self.box(mk, x0 + s0, y0 - ht, z0, x0 + s1, y0 + ht, z1)
            else:
                self.box(mk, x0 - ht, y0 + s0, z0, x0 + ht, y0 + s1, z1)

        # Low concrete curb + dark-metal handrail + glass/louvre infill
        rbox("wall_ext", 0.0, length, 0.0, 0.12, 0.12)
        rbox("alu_frame", 0.0, length, BALC_RAIL_H - 0.045, BALC_RAIL_H, 0.06)
        rbox("alu_frame", 0.0, 0.045, 0.12, BALC_RAIL_H, 0.055)
        rbox("alu_frame", length - 0.045, length, 0.12, BALC_RAIL_H, 0.055)
        if louvre:
            # Architectural vertical slats (laundry / AC loggia screen)
            n = max(4, int(length / 0.16))
            for i in range(1, n):
                s = i * (length / n)
                rbox("alu_frame", s - 0.015, s + 0.015, 0.12, WALL_H - 0.15, 0.045)
        else:
            rbox("glass", 0.045, length - 0.045, 0.12, BALC_RAIL_H - 0.045, 0.02)

    def shaft(self, x0, y0, x1, y1):
        self.box("shaft", x0, y0, 0.0, x1, y1, WALL_H - CAP_H)
        self.box("wall_cap", x0, y0, WALL_H - CAP_H, x1, y1, WALL_H)

    def finalize_and_export(self, filepath):
        # Center on X and Y (Z stays with floor top at 0)
        bmesh.ops.translate(self.bm, verts=self.bm.verts, vec=(-self.w * 0.5, -self.d * 0.5, 0.0))
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)

        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in self.mat_list:
            mesh.materials.append(m)
        for poly in mesh.polygons:
            poly.use_smooth = False

        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj

        os.makedirs(os.path.dirname(filepath), exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=filepath,
            export_format="GLB",
            use_selection=True,
            export_materials="EXPORT",
            export_normals=True,
            export_apply=True,
        )
        size_kb = os.path.getsize(filepath) / 1024.0
        print(f"[units] Exported {self.name} -> {os.path.basename(filepath)} ({size_kb:.1f} KB, {len(mesh.polygons)} faces)")
        return obj


def build_1pn(mats):
    # 1 PN (43.09 m²): 7.6m x 5.7m (matches 1pn.webp) — non-overlapping floor zones
    u = UnitBuilder("Unit_1PN", 7.6, 5.7, mats)
    u.floor_zone("floor_living", 0.0, 2.55, 6.2, 5.7)
    u.floor_zone("floor_living", 0.0, 1.55, 3.25, 2.55)
    u.floor_zone("floor_wet", 0.0, 0.0, 3.25, 1.55)
    u.floor_zone("floor_bed", 3.25, 0.0, 7.6, 2.55)
    u.floor_zone("floor_wet", 6.2, 2.55, 7.6, 5.7)

    # Outer walls
    u.wall(0.0, 5.7, 7.6, 5.7, EXT_T, "wall_ext")
    u.wall(0.0, 0.0, 7.6, 0.0, EXT_T, "wall_ext")
    u.wall(0.0, 0.0, 0.0, 5.7, EXT_T, "wall_ext", openings=[("door", 4.45, 5.45, -42)])
    u.wall(7.6, 0.0, 7.6, 2.55, EXT_T, "wall_ext", openings=[("window", 0.45, 2.15)])
    u.railing(7.6, 2.55, 7.6, 5.7, louvre=False)

    # Interior partitions
    u.wall(0.0, 1.55, 3.25, 1.55, INT_T, "wall_int", openings=[("door", 2.30, 3.10, -40)])
    u.wall(3.25, 0.0, 3.25, 2.55, INT_T, "wall_int")
    u.wall(3.25, 2.55, 7.6, 2.55, INT_T, "wall_int", openings=[("door", 0.15, 1.05, -40)])
    u.wall(6.2, 2.55, 6.2, 5.7, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.35, 2.35)])
    u.shaft(0.15, 0.15, 1.15, 0.55)
    u.shaft(6.3, 5.1, 6.75, 5.55)
    return u


def build_1pn_plus(mats):
    # 1 PN+ (49.46 m²): 8.5m x 5.8m (matches 1pn-plus.webp)
    u = UnitBuilder("Unit_1PN_Plus", 8.5, 5.8, mats)
    u.floor_zone("floor_living", 1.4, 0.0, 8.5, 2.95)
    u.floor_zone("floor_living", 4.1, 2.95, 6.75, 5.8)
    u.floor_zone("floor_living", 6.75, 2.95, 8.5, 3.2)
    u.floor_zone("floor_bed", 0.0, 2.95, 4.1, 5.8)
    u.floor_zone("floor_wet", 0.0, 0.0, 1.4, 2.95)
    u.floor_zone("floor_wet", 6.75, 3.2, 8.5, 5.8)

    # Outer walls
    u.wall(0.0, 5.8, 8.5, 5.8, EXT_T, "wall_ext")
    u.wall(0.0, 0.0, 8.5, 0.0, EXT_T, "wall_ext")
    u.wall(0.0, 2.95, 0.0, 5.8, EXT_T, "wall_ext", openings=[("window", 0.45, 2.35)])
    u.railing(0.0, 0.0, 0.0, 2.95, louvre=False)
    u.wall(8.5, 0.0, 8.5, 5.8, EXT_T, "wall_ext", openings=[("door", 1.75, 2.75, 42)])

    # Interior partitions
    u.wall(0.0, 2.95, 4.1, 2.95, INT_T, "wall_int", openings=[("door", 3.05, 3.95, 40)])
    u.wall(4.1, 2.95, 4.1, 5.8, INT_T, "wall_int")
    u.wall(1.4, 0.0, 1.4, 2.95, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.45, 2.55)])
    u.wall(6.75, 3.2, 6.75, 5.8, INT_T, "wall_int")
    u.wall(6.75, 3.2, 8.5, 3.2, INT_T, "wall_int", openings=[("door", 0.18, 0.98, 42)])
    u.shaft(7.9, 4.9, 8.35, 5.65)
    return u


def build_1pn_goc(mats):
    # 1 PN+ góc (50.48 m²): 8.4m x 6.0m (matches 1pn-goc.webp) — non-overlapping floor zones
    u = UnitBuilder("Unit_1PN_Goc", 8.4, 6.0, mats)
    u.floor_zone("floor_living", 0.0, 3.1, 8.4, 6.0)
    u.floor_zone("floor_living", 0.0, 1.35, 3.25, 3.1)
    u.floor_zone("floor_wet", 0.0, 0.0, 3.25, 1.35)
    u.floor_zone("floor_wet", 3.25, 0.0, 4.85, 3.1)
    u.floor_zone("floor_bed", 4.85, 0.0, 8.4, 3.1)

    # Outer walls (East & South bright corner facades)
    u.wall(0.0, 6.0, 8.4, 6.0, EXT_T, "wall_ext")
    u.wall(0.0, 0.0, 0.0, 6.0, EXT_T, "wall_ext", openings=[("door", 3.8, 4.8, -40)])
    u.railing(0.0, 0.0, 3.25, 0.0, louvre=False)
    u.wall(3.25, 0.0, 8.4, 0.0, EXT_T, "wall_ext", openings=[("window", 0.45, 1.15)])
    u.wall(8.4, 0.0, 8.4, 6.0, EXT_T, "wall_ext", openings=[("window", 0.55, 2.55), ("window", 3.55, 5.45)])

    # Interior partitions
    u.wall(0.0, 1.35, 3.25, 1.35, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.35, 2.45)])
    u.wall(3.25, 0.0, 3.25, 3.1, INT_T, "wall_int")
    u.wall(4.85, 0.0, 4.85, 3.1, INT_T, "wall_int")
    u.wall(3.25, 3.1, 8.4, 3.1, INT_T, "wall_int", openings=[("door", 0.70, 1.45, -42), ("door", 1.75, 2.65, -40)])
    u.shaft(3.38, 0.15, 3.72, 1.15)
    return u


def build_2pn(mats):
    # 2 PN (66.06 m²): 9.0m x 7.35m (matches 2pn.webp) — non-overlapping floor zones
    u = UnitBuilder("Unit_2PN", 9.0, 7.35, mats)
    u.floor_zone("floor_living", 1.35, 0.0, 9.0, 2.9)
    u.floor_zone("floor_living", 3.75, 2.9, 4.7, 4.4)
    u.floor_zone("floor_living", 7.35, 2.9, 9.0, 5.4)
    u.floor_zone("floor_bed", 0.0, 4.4, 7.35, 7.35)
    u.floor_zone("floor_bed", 2.75, 2.9, 3.75, 4.4)
    u.floor_zone("floor_wet", 0.0, 0.0, 1.35, 2.9)
    u.floor_zone("floor_wet", 0.0, 2.9, 2.75, 4.4)
    u.floor_zone("floor_wet", 4.7, 2.9, 7.35, 4.4)
    u.floor_zone("floor_wet", 7.35, 5.4, 9.0, 7.35)

    # Outer walls
    u.wall(0.0, 7.35, 7.35, 7.35, EXT_T, "wall_ext", openings=[("window", 4.35, 6.45)])
    u.railing(7.35, 7.35, 9.0, 7.35, louvre=True)
    u.wall(0.0, 0.0, 9.0, 0.0, EXT_T, "wall_ext")
    u.railing(0.0, 0.0, 0.0, 2.9, louvre=False)
    u.wall(0.0, 2.9, 0.0, 7.35, EXT_T, "wall_ext", openings=[("window", 0.45, 1.05), ("window", 2.05, 3.95)])
    u.wall(9.0, 0.0, 9.0, 7.35, EXT_T, "wall_ext", openings=[("door", 0.35, 1.35, 42)])

    # Interior partitions
    u.wall(1.35, 0.0, 1.35, 2.9, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.45, 2.55)])
    u.wall(0.0, 2.9, 3.75, 2.9, INT_T, "wall_int")
    u.wall(0.0, 4.4, 2.75, 4.4, INT_T, "wall_int", openings=[("door", 1.85, 2.65, -42)])
    u.wall(2.75, 2.9, 2.75, 4.4, INT_T, "wall_int")
    u.wall(3.75, 2.9, 3.75, 7.35, INT_T, "wall_int", openings=[("door", 0.45, 1.35, 42)])
    u.wall(3.75, 4.4, 7.35, 4.4, INT_T, "wall_int", openings=[("door", 0.15, 1.02, 42)])
    u.wall(4.7, 2.9, 7.35, 2.9, INT_T, "wall_int")
    u.wall(4.7, 2.9, 4.7, 4.4, INT_T, "wall_int", openings=[("door", 0.45, 1.25, -42)])
    u.wall(7.35, 2.9, 7.35, 7.35, INT_T, "wall_int", openings=[("door", 2.65, 3.45, -38)])
    u.wall(7.35, 5.4, 9.0, 5.4, INT_T, "wall_int", openings=[("door", 0.15, 0.95, 40)])
    u.shaft(0.15, 3.05, 1.05, 3.42)
    u.shaft(6.35, 3.05, 7.22, 3.42)
    return u


def build_2pn_v2(mats):
    # 2 PN loại 2 (66.31 m²): 9.0m x 7.35m (matches 2pn-2.webp) — non-overlapping floor zones
    u = UnitBuilder("Unit_2PN_V2", 9.0, 7.35, mats)
    u.floor_zone("floor_living", 0.0, 4.45, 7.65, 7.35)
    u.floor_zone("floor_living", 0.0, 1.95, 1.65, 4.45)
    u.floor_zone("floor_living", 4.3, 2.95, 5.25, 4.45)
    u.floor_zone("floor_bed", 1.65, 0.0, 9.0, 2.95)
    u.floor_zone("floor_bed", 5.25, 2.95, 6.25, 4.45)
    u.floor_zone("floor_wet", 0.0, 0.0, 1.65, 1.95)
    u.floor_zone("floor_wet", 1.65, 2.95, 4.3, 4.45)
    u.floor_zone("floor_wet", 6.25, 2.95, 9.0, 4.45)
    u.floor_zone("floor_wet", 7.65, 4.45, 9.0, 7.35)

    # Outer walls
    u.wall(0.0, 7.35, 9.0, 7.35, EXT_T, "wall_ext")
    u.railing(0.0, 0.0, 1.65, 0.0, louvre=True)
    u.wall(1.65, 0.0, 9.0, 0.0, EXT_T, "wall_ext", openings=[("window", 0.9, 3.0), ("window", 4.35, 6.55)])
    u.wall(0.0, 0.0, 0.0, 7.35, EXT_T, "wall_ext", openings=[("door", 6.0, 7.0, -40)])
    u.wall(9.0, 0.0, 9.0, 4.45, EXT_T, "wall_ext", openings=[("window", 3.35, 4.0)])
    u.railing(9.0, 4.45, 9.0, 7.35, louvre=False)

    # Interior partitions
    u.wall(7.65, 4.45, 7.65, 7.35, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.35, 2.45)])
    u.wall(1.65, 0.0, 1.65, 4.45, INT_T, "wall_int", openings=[("door", 0.9, 1.75, 42)])
    u.wall(0.0, 1.95, 1.65, 1.95, INT_T, "wall_int", openings=[("door", 0.7, 1.5, -40)])
    u.wall(1.65, 4.45, 4.3, 4.45, INT_T, "wall_int")
    u.wall(1.65, 2.95, 5.25, 2.95, INT_T, "wall_int", openings=[("door", 2.7, 3.55, -42)])
    u.wall(4.3, 2.95, 4.3, 4.45, INT_T, "wall_int", openings=[("door", 0.2, 1.0, 42)])
    u.wall(5.25, 0.0, 5.25, 4.45, INT_T, "wall_int", openings=[("door", 3.15, 4.05, -40)])
    u.wall(5.25, 4.45, 9.0, 4.45, INT_T, "wall_int")
    u.wall(6.25, 2.95, 9.0, 2.95, INT_T, "wall_int", openings=[("door", 0.18, 0.98, 42)])
    u.wall(6.25, 2.95, 6.25, 4.45, INT_T, "wall_int")
    u.shaft(1.78, 3.92, 2.68, 4.32)
    u.shaft(7.95, 3.92, 8.85, 4.32)
    return u


def build_3pn(mats):
    # 3 PN (98.89 m²): 11.5m x 8.6m (matches 3pn.webp — Tầng 22 B22.09) — non-overlapping floor zones
    u = UnitBuilder("Unit_3PN", 11.5, 8.6, mats)
    u.floor_zone("floor_living", 0.0, 3.85, 6.85, 8.6)
    u.floor_zone("floor_living", 0.0, 1.6, 2.9, 3.85)
    u.floor_zone("floor_living", 6.85, 3.85, 8.6, 5.2)
    u.floor_zone("floor_wet", 0.0, 0.0, 2.9, 1.6)
    u.floor_zone("floor_bed", 2.9, 0.0, 8.6, 3.85)
    u.floor_zone("floor_bed", 8.6, 1.6, 11.5, 6.4)
    u.floor_zone("floor_wet", 8.6, 0.0, 11.5, 1.6)
    u.floor_zone("floor_wet", 6.85, 5.2, 8.6, 8.6)
    u.floor_zone("floor_wet", 8.6, 6.4, 11.5, 8.6)

    # Outer walls
    u.wall(0.0, 8.6, 11.5, 8.6, EXT_T, "wall_ext", openings=[("door", 3.1, 4.15, -38)])
    u.wall(0.0, 1.6, 0.0, 8.6, EXT_T, "wall_ext", openings=[("window", 2.6, 4.8), ("window", 5.2, 6.6)])
    u.railing(0.0, 0.0, 2.9, 0.0, louvre=False)
    u.wall(2.9, 0.0, 8.6, 0.0, EXT_T, "wall_ext", openings=[("window", 0.5, 2.35), ("window", 3.4, 5.2)])
    u.railing(8.6, 0.0, 11.5, 0.0, louvre=False)
    u.wall(11.5, 0.0, 11.5, 8.6, EXT_T, "wall_ext", openings=[("window", 2.5, 5.2)])

    # Interior partitions
    u.wall(0.0, 1.6, 2.9, 1.6, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.35, 2.45)])
    u.wall(2.9, 0.0, 2.9, 3.85, INT_T, "wall_int")
    u.wall(5.75, 0.0, 5.75, 3.85, INT_T, "wall_int")
    u.wall(2.9, 3.85, 8.6, 3.85, INT_T, "wall_int", openings=[("door", 1.85, 2.75, -42), ("door", 4.7, 5.55, -42)])
    u.wall(8.6, 0.0, 8.6, 6.4, INT_T, "wall_int", openings=[("door", 4.05, 4.98, 40)])
    u.wall(8.6, 1.6, 11.5, 1.6, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.35, 2.5)])
    u.wall(6.85, 5.2, 6.85, 8.6, INT_T, "wall_int")
    u.wall(6.85, 5.2, 8.6, 5.2, INT_T, "wall_int", openings=[("door", 0.2, 1.0, 42)])
    u.wall(8.6, 6.4, 11.5, 6.4, INT_T, "wall_int", openings=[("door", 0.95, 1.78, 42)])
    u.shaft(10.55, 8.0, 11.35, 8.45)
    return u


def render_preview(obj, out_png):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.film_transparent = False
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    if scene.world:
        scene.world.color = (0.04, 0.07, 0.12)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.clip_start = 0.2
    cam_data.clip_end = 200.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    bbox = [obj.matrix_world @ mathutils.Vector(c) for c in obj.bound_box]
    xs = [v.x for v in bbox]
    ys = [v.y for v in bbox]
    zs = [v.z for v in bbox]
    cx, cy, cz = (min(xs) + max(xs)) * 0.5, (min(ys) + max(ys)) * 0.5, (min(zs) + max(zs)) * 0.5
    span = max(max(xs) - min(xs), max(ys) - min(ys), 6.0)
    cam_obj.location = (cx + span * 0.85, cy - span * 1.05, cz + span * 0.95)
    direction = mathutils.Vector((cx, cy, cz)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)


def main():
    args = parse_args()
    os.makedirs(args.out_dir, exist_ok=True)
    if args.preview_dir:
        os.makedirs(args.preview_dir, exist_ok=True)

    specs = [
        ("unit-1pn.glb", build_1pn),
        ("unit-1pn-plus.glb", build_1pn_plus),
        ("unit-1pn-goc.glb", build_1pn_goc),
        ("unit-2pn.glb", build_2pn),
        ("unit-2pn-v2.glb", build_2pn_v2),
        ("unit-3pn.glb", build_3pn),
    ]

    for filename, fn in specs:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        mats = create_materials()
        builder = fn(mats)
        out_glb = os.path.join(args.out_dir, filename)
        obj = builder.finalize_and_export(out_glb)
        if args.preview_dir:
            png = os.path.join(args.preview_dir, filename.replace(".glb", ".png"))
            render_preview(obj, png)

    print("[units] All 6 unfurnished 3D apartment shells exported successfully.")


if __name__ == "__main__":
    main()
