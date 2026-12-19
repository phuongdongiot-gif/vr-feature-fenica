"""
Blender 5.x headless generator for Fenica unfurnished 3D cutaway apartment shells.

Generates 6 clean, furniture-free architectural apartment models matching Fenica's official layouts 1:1:
  - unit-1pn.glb       (1 PN, 43.09 m², 7.6m x 5.7m  — matches 1pn.webp / A-09)
  - unit-1pn-plus.glb  (1 PN+, 49.46 m², 8.5m x 5.8m — matches 1pn-plus.webp / A-14)
  - unit-1pn-goc.glb   (1 PN+ góc, 50.48 m², 8.4m x 6.0m — matches 1pn-goc.webp / A-10)
  - unit-2pn.glb       (2 PN, 66.06 m², 9.0m x 7.35m — matches 2pn.webp / A-15)
  - unit-2pn-v2.glb    (2 PN loại 2, 66.31 m², 9.0m x 7.35m — matches 2pn-2.webp / B-07)
  - unit-3pn.glb       (3 PN, 98.89 m², 11.5m x 8.6m — matches 3pn.webp / B22.09)

Coordinate convention:
  - Blender metric meters, X = left..right (0..W), Y = bottom..top (0..D), Z = elevation.
  - Exported centered on X/Y with main floor finish top at Z=0 (glTF Y=0, -Z = top of 2D plan, +Z = bottom).
  - Structural slab sits at Z=[-0.22..-0.04]; non-overlapping floor zones sit cleanly on top [-0.04..0.0]
    (wet zones stepped realistically -10mm to Z=-0.01) so zero z-fighting occurs at any viewing distance.
  - Door openings use explicit (hinge='start'|'end', side=+1|-1) so every leaf hinges on the exact
    architectural side and swings cleanly inward (45 deg) over a solid threshold sill.
"""

import argparse
import math
import os
import sys

import bmesh
import bpy
import mathutils

WALL_H = 2.25
SLAB_H = 0.22
SLAB_TOP = -0.04
CAP_H = 0.04
EXT_T = 0.18
INT_T = 0.11
DOOR_H = 1.98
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


def make_mat(name, hex_color, roughness=0.65, metallic=0.0, alpha=1.0):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = False
    rgba = (*hex_to_linear(hex_color), alpha)
    mat.diffuse_color = rgba
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 0.99:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def create_materials():
    return {
        "slab": make_mat("Fenica_Slab", "#263140", roughness=0.72, metallic=0.05),
        "wall_ext": make_mat("Fenica_Wall_Ext", "#e7e4dd", roughness=0.74),
        "wall_int": make_mat("Fenica_Wall_Int", "#f3f1ec", roughness=0.78),
        "wall_cap": make_mat("Fenica_Wall_Cap", "#364252", roughness=0.60, metallic=0.05),
        "floor_living": make_mat("Fenica_Floor_Marble", "#dfe3e8", roughness=0.38, metallic=0.02),
        "floor_bed": make_mat("Fenica_Floor_Wood", "#caa67a", roughness=0.52, metallic=0.0),
        "floor_wet": make_mat("Fenica_Floor_Tile", "#646d78", roughness=0.56, metallic=0.02),
        "grout": make_mat("Fenica_Floor_Grout", "#aeb6c0", roughness=0.75),
        "grout_wet": make_mat("Fenica_Wet_Grout", "#4b535d", roughness=0.75),
        "door_frame": make_mat("Fenica_Door_Frame", "#5a4430", roughness=0.55),
        "door_leaf": make_mat("Fenica_Door_Leaf", "#947150", roughness=0.46),
        "alu_frame": make_mat("Fenica_Alu_Frame", "#29303a", roughness=0.35, metallic=0.55),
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
    """Creates a thin vertical door leaf extending along angle_rad from pivot_xy."""
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    rot = mathutils.Matrix.Rotation(angle_rad, 4, "Z")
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

        # Structural slab spans slightly beyond outer walls so door thresholds never expose background holes
        pad = EXT_T * 0.5
        self.box("slab", -pad, -pad, -SLAB_H, width + pad, depth + pad, SLAB_TOP)
        # Subtle gold architectural plinth trim along bottom perimeter
        self.box("trim_gold", -pad - 0.01, -pad - 0.01, -SLAB_H, width + pad + 0.01, -pad + 0.025, -SLAB_H + 0.026)
        self.box("trim_gold", -pad - 0.01, depth + pad - 0.025, -SLAB_H, width + pad + 0.01, depth + pad + 0.01, -SLAB_H + 0.026)
        self.box("trim_gold", -pad - 0.01, -pad - 0.01, -SLAB_H, -pad + 0.025, depth + pad + 0.01, -SLAB_H + 0.026)
        self.box("trim_gold", width + pad - 0.025, -pad - 0.01, -SLAB_H, width + pad + 0.01, depth + pad + 0.01, -SLAB_H + 0.026)

    def box(self, mat_key, x0, y0, z0, x1, y1, z1):
        add_box(self.bm, self.mat_idx[mat_key], x0, y0, z0, x1, y1, z1)

    def floor_zone(self, mat_key, x0, y0, x1, y1):
        """Non-overlapping 30-40mm solid floor finish on top of structural slab (zero z-fighting)."""
        zt = 0.004 if mat_key == "floor_bed" else (-0.010 if mat_key == "floor_wet" else 0.0)
        self.box(mat_key, x0, y0, SLAB_TOP, x1, y1, zt)
        # Crisp recessed tile grid lines (5mm proud only on dedicated grout strips -> zero coplanar flicker)
        if mat_key == "floor_living":
            step = 0.80
            x = x0 + step
            while x < x1 - 0.12:
                self.box("grout", x - 0.005, y0 + 0.02, zt, x + 0.005, y1 - 0.02, zt + 0.003)
                x += step
            y = y0 + step
            while y < y1 - 0.12:
                self.box("grout", x0 + 0.02, y - 0.005, zt, x1 - 0.02, y + 0.005, zt + 0.003)
                y += step
        elif mat_key == "floor_wet":
            step = 0.50
            x = x0 + step
            while x < x1 - 0.08:
                self.box("grout_wet", x - 0.005, y0 + 0.02, zt, x + 0.005, y1 - 0.02, zt + 0.003)
                x += step
            y = y0 + step
            while y < y1 - 0.08:
                self.box("grout_wet", x0 + 0.02, y - 0.005, zt, x1 - 0.02, y + 0.005, zt + 0.003)
                y += step

    def wall(self, x0, y0, x1, y1, thickness=INT_T, mat_key="wall_int", openings=None, height=WALL_H):
        """
        Axis-aligned wall from (x0,y0) to (x1,y1) with openings:
          - ('door', s0, s1, hinge, side)
              hinge: 'start' (at s0) or 'end' (at s1)
              side:  +1 (swings toward +Y on horizontal walls, +X on vertical walls)
                     -1 (swings toward -Y on horizontal walls, -X on vertical walls)
          - ('window', s0, s1)
          - ('slider', s0, s1)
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

        def seg_box(mk, s0, s1, z0, z1, t_override=None):
            h_t = (t_override or thickness) * 0.5
            if horizontal:
                self.box(mk, x0 + s0, y0 - h_t, z0, x0 + s1, y0 + h_t, z1)
            else:
                self.box(mk, x0 - h_t, y0 + s0, z0, x0 + h_t, y0 + s1, z1)

        cursor = 0.0
        for op in ops:
            kind, s0, s1 = op[0], max(0.0, op[1]), min(length, op[2])
            if s0 > cursor + 0.01:
                seg_box(mat_key, cursor, s0, 0.0, height - CAP_H)
                seg_box("wall_cap", cursor, s0, height - CAP_H, height)

            if kind == "door":
                hinge = op[3] if len(op) > 3 else "start"
                side = op[4] if len(op) > 4 else 1
                # Solid sill under doorway so background never peeks through open entrance doors
                seg_box("floor_living", s0, s1, SLAB_TOP, 0.002, thickness + 0.02)
                # Lintel above door
                seg_box(mat_key, s0, s1, DOOR_H, height - CAP_H)
                seg_box("wall_cap", s0, s1, height - CAP_H, height)
                # Timber door jambs & header
                ft = 0.045
                seg_box("door_frame", s0, s0 + ft, 0.0, DOOR_H, thickness + 0.025)
                seg_box("door_frame", s1 - ft, s1, 0.0, DOOR_H, thickness + 0.025)
                seg_box("door_frame", s0, s1, DOOR_H - ft, DOOR_H, thickness + 0.025)

                # Clean 48-degree inward architectural door leaf from exact hinge corner
                leaf_w = max(0.32, (s1 - s0) - 2 * ft)
                open_rad = math.radians(48.0)
                if horizontal:
                    if hinge == "start":
                        px, py = x0 + s0 + ft, y0
                        ang = open_rad if side > 0 else -open_rad
                    else:
                        px, py = x0 + s1 - ft, y0
                        ang = (math.pi - open_rad) if side > 0 else (math.pi + open_rad)
                else:
                    if hinge == "start":
                        px, py = x0, y0 + s0 + ft
                        ang = (math.pi * 0.5 - open_rad) if side > 0 else (math.pi * 0.5 + open_rad)
                    else:
                        px, py = x0, y0 + s1 - ft
                        ang = (-math.pi * 0.5 + open_rad) if side > 0 else (-math.pi * 0.5 - open_rad)
                add_rotated_box(self.bm, self.mat_idx["door_leaf"], (px, py), leaf_w, 0.04, 0.01, DOOR_H - ft - 0.01, ang)

            elif kind == "window":
                seg_box(mat_key, s0, s1, 0.0, WIN_SILL)
                seg_box(mat_key, s0, s1, WIN_TOP, height - CAP_H)
                seg_box("wall_cap", s0, s1, height - CAP_H, height)
                ft = 0.05
                seg_box("alu_frame", s0, s1, WIN_SILL, WIN_SILL + ft, thickness * 0.72)
                seg_box("alu_frame", s0, s1, WIN_TOP - ft, WIN_TOP, thickness * 0.72)
                seg_box("alu_frame", s0, s0 + ft, WIN_SILL, WIN_TOP, thickness * 0.72)
                seg_box("alu_frame", s1 - ft, s1, WIN_SILL, WIN_TOP, thickness * 0.72)
                mid = (s0 + s1) * 0.5
                seg_box("alu_frame", mid - 0.02, mid + 0.02, WIN_SILL, WIN_TOP, thickness * 0.6)
                seg_box("glass", s0 + ft, s1 - ft, WIN_SILL + ft, WIN_TOP - ft, 0.025)

            elif kind == "slider":
                seg_box("floor_wet", s0, s1, SLAB_TOP, -0.004, thickness + 0.02)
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

            cursor = max(cursor, s1)

        if cursor < length - 0.01:
            seg_box(mat_key, cursor, length, 0.0, height - CAP_H)
            seg_box("wall_cap", cursor, length, height - CAP_H, height)

    def railing(self, x0, y0, x1, y1, louvre=False):
        dx = x1 - x0
        dy = y1 - y0
        horizontal = abs(dx) >= abs(dy)
        length = abs(dx) if horizontal else abs(dy)
        if length < 0.05:
            return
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

        rbox("wall_ext", 0.0, length, 0.0, 0.12, 0.12)
        rbox("alu_frame", 0.0, length, BALC_RAIL_H - 0.045, BALC_RAIL_H, 0.06)
        rbox("alu_frame", 0.0, 0.045, 0.12, BALC_RAIL_H, 0.055)
        rbox("alu_frame", length - 0.045, length, 0.12, BALC_RAIL_H, 0.055)
        if louvre:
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
    # 1 PN (43.09 m²): 7.6m x 5.7m — matches 1pn.webp & A-09 on floor plan 1:1
    u = UnitBuilder("Unit_1PN", 7.6, 5.7, mats)
    u.floor_zone("floor_living", 0.0, 2.55, 6.25, 5.7)
    u.floor_zone("floor_living", 0.0, 1.55, 3.25, 2.55)
    u.floor_zone("floor_wet", 0.0, 0.0, 3.25, 1.55)       # WC bottom-left
    u.floor_zone("floor_bed", 3.25, 0.0, 7.6, 2.55)       # Bedroom bottom-right
    u.floor_zone("floor_wet", 6.25, 2.55, 7.6, 5.7)       # Logia top-right

    # Outer walls
    u.wall(0.0, 5.7, 7.6, 5.7, EXT_T, "wall_ext")
    u.wall(0.0, 0.0, 7.6, 0.0, EXT_T, "wall_ext")
    # Main entrance on left-top, hinged at TOP (end), swinging inward +X
    u.wall(0.0, 0.0, 0.0, 5.7, EXT_T, "wall_ext", openings=[("door", 4.50, 5.50, "end", +1)])
    u.wall(7.6, 0.0, 7.6, 2.55, EXT_T, "wall_ext", openings=[("window", 0.35, 2.20)])
    # Logia railing: lower glass + upper laundry louvre screen
    u.railing(7.6, 2.55, 7.6, 4.55, louvre=False)
    u.railing(7.6, 4.55, 7.6, 5.7, louvre=True)

    # Interior partitions
    # WC door on top wall, hinged at RIGHT (end), swinging inward -Y
    u.wall(0.0, 1.55, 3.25, 1.55, INT_T, "wall_int", openings=[("door", 2.35, 3.10, "end", -1)])
    u.wall(3.25, 0.0, 3.25, 2.55, INT_T, "wall_int")
    # Bedroom door on top wall, hinged at LEFT (start), swinging inward -Y
    u.wall(3.25, 2.55, 7.6, 2.55, INT_T, "wall_int", openings=[("door", 0.12, 0.98, "start", -1)])
    # Balcony slider into logia
    u.wall(6.25, 2.55, 6.25, 5.7, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.25, 2.30)])
    u.shaft(0.16, 0.16, 1.20, 0.56)
    u.shaft(6.35, 5.15, 6.76, 5.56)
    return u


def build_1pn_plus(mats):
    # 1 PN+ (49.46 m²): 8.5m x 5.8m — matches 1pn-plus.webp & A-14 on floor plan 1:1
    u = UnitBuilder("Unit_1PN_Plus", 8.5, 5.8, mats)
    u.floor_zone("floor_living", 1.45, 0.0, 8.5, 2.95)
    u.floor_zone("floor_living", 4.15, 2.95, 6.75, 5.8)   # Open +1 alcove
    u.floor_zone("floor_living", 6.75, 2.95, 8.5, 3.20)   # Foyer strip under WC
    u.floor_zone("floor_bed", 0.0, 2.95, 4.15, 5.8)       # Bedroom top-left
    u.floor_zone("floor_wet", 0.0, 0.0, 1.45, 2.95)       # Logia bottom-left
    u.floor_zone("floor_wet", 6.75, 3.20, 8.5, 5.8)       # WC top-right

    # Outer walls
    u.wall(0.0, 5.8, 8.5, 5.8, EXT_T, "wall_ext")
    u.wall(0.0, 0.0, 8.5, 0.0, EXT_T, "wall_ext")
    u.wall(0.0, 2.95, 0.0, 5.8, EXT_T, "wall_ext", openings=[("window", 0.40, 2.45)])
    # Logia outer edge: lower laundry louvre + upper glass railing
    u.railing(0.0, 0.0, 0.0, 1.05, louvre=True)
    u.railing(0.0, 1.05, 0.0, 2.95, louvre=False)
    # Main entrance on right wall, hinged at TOP (end), swinging inward -X
    u.wall(8.5, 0.0, 8.5, 5.8, EXT_T, "wall_ext", openings=[("door", 1.75, 2.75, "end", -1)])

    # Interior partitions
    # Bedroom door on bottom wall, hinged at RIGHT (end), swinging inward +Y
    u.wall(0.0, 2.95, 4.15, 2.95, INT_T, "wall_int", openings=[("door", 3.12, 3.98, "end", +1)])
    u.wall(4.15, 2.95, 4.15, 5.8, INT_T, "wall_int")
    # Logia glass slider
    u.wall(1.45, 0.0, 1.45, 2.95, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.65, 2.75)])
    # WC walls & door on bottom wall, hinged at LEFT (start), swinging inward +Y
    u.wall(6.75, 3.20, 6.75, 5.8, INT_T, "wall_int")
    u.wall(6.75, 3.20, 8.5, 3.20, INT_T, "wall_int", openings=[("door", 0.20, 0.96, "start", +1)])
    u.shaft(7.92, 4.95, 8.35, 5.65)
    u.shaft(1.06, 0.14, 1.35, 0.50)
    return u


def build_1pn_goc(mats):
    # 1 PN+ góc (50.48 m²): 8.4m x 6.0m — matches 1pn-goc.webp & A-10 on floor plan 1:1
    u = UnitBuilder("Unit_1PN_Goc", 8.4, 6.0, mats)
    u.floor_zone("floor_living", 0.0, 3.05, 8.4, 6.0)     # Kitchen, Dining & +1 corner
    u.floor_zone("floor_living", 0.0, 1.35, 3.25, 3.05)   # Living room
    u.floor_zone("floor_wet", 0.0, 0.0, 3.25, 1.35)       # Logia bottom-left
    u.floor_zone("floor_wet", 3.25, 0.0, 4.85, 3.05)      # WC bottom-center
    u.floor_zone("floor_bed", 4.85, 0.0, 8.4, 3.05)       # Bedroom bottom-right

    # Outer walls (East & South bright corner facades)
    u.wall(0.0, 6.0, 8.4, 6.0, EXT_T, "wall_ext")
    # Main entrance on left wall, hinged at BOTTOM (start), swinging inward +X
    u.wall(0.0, 0.0, 0.0, 6.0, EXT_T, "wall_ext", openings=[("door", 3.85, 4.85, "start", +1)])
    # Logia railing: left glass + right laundry louvre
    u.railing(0.0, 0.0, 1.90, 0.0, louvre=False)
    u.railing(1.90, 0.0, 3.25, 0.0, louvre=True)
    # Bottom wall along WC (with small transom window) + solid Bedroom south wall
    u.wall(3.25, 0.0, 8.4, 0.0, EXT_T, "wall_ext", openings=[("window", 0.65, 1.30)])
    # Right facade windows (Bedroom + corner +1)
    u.wall(8.4, 0.0, 8.4, 6.0, EXT_T, "wall_ext", openings=[("window", 0.45, 2.50), ("window", 3.55, 5.55)])

    # Interior partitions
    u.wall(0.0, 1.35, 3.25, 1.35, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.35, 2.45)])
    u.wall(3.25, 0.0, 3.25, 3.05, INT_T, "wall_int")
    u.wall(4.85, 0.0, 4.85, 3.05, INT_T, "wall_int")
    # WC door (hinged RIGHT, inward -Y) + Bedroom door (hinged LEFT, inward -Y)
    u.wall(
        3.25,
        3.05,
        8.4,
        3.05,
        INT_T,
        "wall_int",
        openings=[("door", 0.72, 1.48, "end", -1), ("door", 1.78, 2.64, "start", -1)],
    )
    u.shaft(3.36, 0.16, 3.72, 1.15)
    u.shaft(2.82, 0.96, 3.16, 1.26)
    return u


def build_2pn(mats):
    # 2 PN (66.06 m²): 9.0m x 7.35m — matches 2pn.webp & A-15 on floor plan 1:1
    u = UnitBuilder("Unit_2PN", 9.0, 7.35, mats)
    u.floor_zone("floor_living", 1.40, 0.0, 9.0, 2.90)    # Living & Dining
    u.floor_zone("floor_living", 3.75, 2.90, 4.70, 4.40)  # Center hallway
    u.floor_zone("floor_living", 7.35, 2.90, 9.0, 5.45)   # Kitchen galley
    u.floor_zone("floor_bed", 0.0, 4.40, 7.35, 7.35)      # Master Bed (left) + Bed 2 (center)
    u.floor_zone("floor_bed", 2.75, 2.90, 3.75, 4.40)     # Master Bed private foyer
    u.floor_zone("floor_wet", 0.0, 0.0, 1.40, 2.90)       # Living Logia (bottom-left)
    u.floor_zone("floor_wet", 0.0, 2.90, 2.75, 4.40)      # Master WC (mid-left)
    u.floor_zone("floor_wet", 4.70, 2.90, 7.35, 4.40)     # Common WC (mid-right)
    u.floor_zone("floor_wet", 7.35, 5.45, 9.0, 7.35)      # Laundry Logia (top-right)

    # Outer walls
    u.wall(0.0, 7.35, 7.35, 7.35, EXT_T, "wall_ext", openings=[("window", 4.40, 6.45)])
    u.railing(7.35, 7.35, 9.0, 7.35, louvre=True)
    u.wall(0.0, 0.0, 9.0, 0.0, EXT_T, "wall_ext")
    u.railing(0.0, 0.0, 0.0, 2.90, louvre=False)
    u.wall(0.0, 2.90, 0.0, 7.35, EXT_T, "wall_ext", openings=[("window", 0.60, 1.25), ("window", 2.05, 4.05)])
    # Main entrance on right-bottom, hinged at BOTTOM (start), swinging inward -X
    u.wall(9.0, 0.0, 9.0, 7.35, EXT_T, "wall_ext", openings=[("door", 0.25, 1.25, "start", -1)])

    # Interior partitions
    u.wall(1.40, 0.0, 1.40, 2.90, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.65, 2.75)])
    u.wall(0.0, 2.90, 3.75, 2.90, INT_T, "wall_int")
    # Master WC top wall: door hinged RIGHT (end), swinging inward -Y into Master WC
    u.wall(0.0, 4.40, 2.75, 4.40, INT_T, "wall_int", openings=[("door", 1.92, 2.66, "end", -1)])
    u.wall(2.75, 2.90, 2.75, 4.40, INT_T, "wall_int")
    # Master Bed partition & foyer entrance door: hinged BOTTOM (start), swinging inward -X
    u.wall(3.75, 2.90, 3.75, 7.35, INT_T, "wall_int", openings=[("door", 0.45, 1.35, "start", -1)])
    # Bed 2 bottom wall: door hinged LEFT (start), swinging inward +Y into Bed 2
    u.wall(3.75, 4.40, 7.35, 4.40, INT_T, "wall_int", openings=[("door", 0.14, 0.98, "start", +1)])
    u.wall(4.70, 2.90, 7.35, 2.90, INT_T, "wall_int")
    # Common WC left wall: door hinged TOP (end), swinging inward +X into Common WC
    u.wall(4.70, 2.90, 4.70, 4.40, INT_T, "wall_int", openings=[("door", 0.52, 1.28, "end", +1)])
    # Solid wall between Bed 2 / Common WC and Kitchen / Laundry Logia (NO door to Bed 2)
    u.wall(7.35, 2.90, 7.35, 7.35, INT_T, "wall_int")
    # Laundry Logia bottom wall: door from Kitchen hinged LEFT (start), swinging inward +Y
    u.wall(7.35, 5.45, 9.0, 5.45, INT_T, "wall_int", openings=[("door", 0.14, 0.94, "start", +1)])
    u.shaft(0.15, 3.04, 1.08, 3.42)
    u.shaft(6.30, 3.04, 7.22, 3.42)
    return u


def build_2pn_v2(mats):
    # 2 PN loại 2 (66.31 m²): 9.0m x 7.35m — matches 2pn-2.webp & B-07 on floor plan 1:1
    u = UnitBuilder("Unit_2PN_V2", 9.0, 7.35, mats)
    u.floor_zone("floor_living", 0.0, 4.45, 7.60, 7.35)   # Living & Dining (top)
    u.floor_zone("floor_living", 0.0, 1.90, 1.65, 4.45)   # Kitchen galley (left)
    u.floor_zone("floor_living", 4.30, 2.95, 5.25, 4.45)  # Center hallway
    u.floor_zone("floor_bed", 1.65, 0.0, 9.0, 2.95)       # Bed 2 (bottom-left) + Master Bed (bottom-right)
    u.floor_zone("floor_bed", 5.25, 2.95, 6.25, 4.45)     # Master Bed private foyer
    u.floor_zone("floor_wet", 0.0, 0.0, 1.65, 1.90)       # Laundry Logia (bottom-left)
    u.floor_zone("floor_wet", 1.65, 2.95, 4.30, 4.45)     # Common WC (mid-left)
    u.floor_zone("floor_wet", 6.25, 2.95, 9.0, 4.45)      # Master WC (mid-right)
    u.floor_zone("floor_wet", 7.60, 4.45, 9.0, 7.35)      # Living Logia (top-right)

    # Outer walls
    u.wall(0.0, 7.35, 9.0, 7.35, EXT_T, "wall_ext")
    u.railing(0.0, 0.0, 1.65, 0.0, louvre=True)
    u.wall(1.65, 0.0, 9.0, 0.0, EXT_T, "wall_ext", openings=[("window", 0.80, 2.90), ("window", 4.30, 6.50)])
    # Main entrance on left-top, hinged at TOP (end), swinging inward +X
    u.wall(0.0, 0.0, 0.0, 7.35, EXT_T, "wall_ext", openings=[("door", 6.10, 7.10, "end", +1)])
    u.wall(9.0, 0.0, 9.0, 4.45, EXT_T, "wall_ext", openings=[("window", 3.20, 3.85)])
    u.railing(9.0, 4.45, 9.0, 7.35, louvre=False)

    # Interior partitions
    u.wall(7.60, 4.45, 7.60, 7.35, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.15, 2.25)])
    # Solid wall between Kitchen/Laundry and Common WC/Bed 2 (NO door to Bed 2)
    u.wall(1.65, 0.0, 1.65, 4.45, INT_T, "wall_int")
    # Laundry Logia top wall: door from Kitchen hinged RIGHT (end), swinging inward -Y
    u.wall(0.0, 1.90, 1.65, 1.90, INT_T, "wall_int", openings=[("door", 0.72, 1.52, "end", -1)])
    u.wall(1.65, 4.45, 4.30, 4.45, INT_T, "wall_int")
    # Bed 2 top wall: door hinged RIGHT (end), swinging inward -Y into Bed 2
    u.wall(1.65, 2.95, 5.25, 2.95, INT_T, "wall_int", openings=[("door", 2.64, 3.48, "end", -1)])
    # Common WC right wall: door hinged BOTTOM (start), swinging inward -X into Common WC
    u.wall(4.30, 2.95, 4.30, 4.45, INT_T, "wall_int", openings=[("door", 0.18, 0.94, "start", -1)])
    # Master Bed partition & foyer entrance door: hinged TOP (end), swinging inward +X
    u.wall(5.25, 0.0, 5.25, 4.45, INT_T, "wall_int", openings=[("door", 3.10, 4.00, "end", +1)])
    u.wall(5.25, 4.45, 9.0, 4.45, INT_T, "wall_int")
    # Master WC bottom wall: door hinged LEFT (start), swinging inward +Y into Master WC
    u.wall(6.25, 2.95, 9.0, 2.95, INT_T, "wall_int", openings=[("door", 0.14, 0.88, "start", +1)])
    u.wall(6.25, 2.95, 6.25, 4.45, INT_T, "wall_int")
    u.shaft(1.78, 3.92, 2.70, 4.32)
    u.shaft(7.95, 3.92, 8.85, 4.32)
    return u


def build_3pn(mats):
    # 3 PN (98.89 m²): 11.5m x 8.6m — matches 3pn.webp & B22.09 on Floor 22 plan 1:1
    u = UnitBuilder("Unit_3PN", 11.5, 8.6, mats)
    u.floor_zone("floor_living", 0.0, 3.85, 6.85, 8.6)    # Living, Dining & Kitchen
    u.floor_zone("floor_living", 0.0, 1.60, 2.90, 3.85)   # Living sofa corner
    u.floor_zone("floor_living", 6.85, 3.85, 8.60, 5.20)  # Bedroom hallway
    u.floor_zone("floor_wet", 0.0, 0.0, 2.90, 1.60)       # Living Logia (bottom-left)
    u.floor_zone("floor_bed", 2.90, 0.0, 8.60, 3.85)      # Bed 2 + Bed 3 (bottom-center)
    u.floor_zone("floor_bed", 8.60, 1.60, 11.5, 6.55)     # Master Bed (mid-right)
    u.floor_zone("floor_wet", 8.60, 0.0, 11.5, 1.60)      # Master Logia (bottom-right)
    u.floor_zone("floor_wet", 6.85, 5.20, 8.60, 8.6)      # Common WC (top-center-right)
    u.floor_zone("floor_wet", 8.60, 6.55, 11.5, 8.6)      # Master WC (top-right)

    # Outer walls
    # Main entrance on top wall, hinged RIGHT (end), swinging inward -Y
    u.wall(0.0, 8.6, 11.5, 8.6, EXT_T, "wall_ext", openings=[("door", 3.15, 4.15, "end", -1)])
    # Left outer facade with 2 living/dining windows
    u.wall(0.0, 1.60, 0.0, 8.6, EXT_T, "wall_ext", openings=[("window", 0.60, 2.90), ("window", 4.00, 6.00)])
    # Bottom facade: Living Logia + Bed 2 & Bed 3 windows + Master Logia
    u.railing(0.0, 0.0, 1.20, 0.0, louvre=True)
    u.railing(1.20, 0.0, 2.90, 0.0, louvre=False)
    u.wall(2.90, 0.0, 8.60, 0.0, EXT_T, "wall_ext", openings=[("window", 0.55, 2.35), ("window", 3.35, 5.15)])
    u.railing(8.60, 0.0, 10.30, 0.0, louvre=False)
    u.railing(10.30, 0.0, 11.5, 0.0, louvre=True)
    # Right wall is a solid party wall (shared with B22.08; daylight enters through Master Logia slider)
    u.wall(11.5, 0.0, 11.5, 8.6, EXT_T, "wall_ext")

    # Interior partitions
    u.wall(0.0, 1.60, 2.90, 1.60, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.35, 2.45)])
    u.wall(2.90, 0.0, 2.90, 3.85, INT_T, "wall_int")
    u.wall(5.75, 0.0, 5.75, 3.85, INT_T, "wall_int")
    # Bed 2 & Bed 3 doors: both hinged RIGHT (end), swinging inward -Y
    u.wall(
        2.90,
        3.85,
        8.60,
        3.85,
        INT_T,
        "wall_int",
        openings=[("door", 1.85, 2.70, "end", -1), ("door", 4.65, 5.50, "end", -1)],
    )
    # Master Bed partition & door on left wall: hinged TOP (end), swinging inward +X
    u.wall(8.60, 0.0, 8.60, 8.6, INT_T, "wall_int", openings=[("door", 4.05, 4.95, "end", +1)])
    u.wall(8.60, 1.60, 11.5, 1.60, EXT_T * 0.85, "wall_ext", openings=[("slider", 0.30, 2.55)])
    # Common WC walls: door on bottom wall hinged LEFT (start), swinging inward +Y
    u.wall(6.85, 5.20, 6.85, 8.6, INT_T, "wall_int")
    u.wall(6.85, 5.20, 8.60, 5.20, INT_T, "wall_int", openings=[("door", 0.20, 0.98, "start", +1)])
    # Master WC bottom wall: door hinged RIGHT (end), swinging inward +Y
    u.wall(8.60, 6.55, 11.5, 6.55, INT_T, "wall_int", openings=[("door", 1.00, 1.78, "end", +1)])
    u.shaft(10.45, 8.05, 11.35, 8.48)
    return u


def render_preview(obj, out_png, top_down=False):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 900
    scene.render.resolution_y = 660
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
    if top_down:
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = span * 1.18
        cam_obj.location = (cx, cy, cz + 25.0)
        cam_obj.rotation_euler = (0.0, 0.0, 0.0)
    else:
        cam_obj.location = (cx + span * 0.35, cy - span * 1.12, cz + span * 1.08)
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
            base = filename.replace(".glb", "")
            render_preview(obj, os.path.join(args.preview_dir, f"{base}-top.png"), top_down=True)
            render_preview(obj, os.path.join(args.preview_dir, f"{base}-iso.png"), top_down=False)

    print("[units] All 6 unfurnished 3D apartment shells exported successfully.")


if __name__ == "__main__":
    main()
