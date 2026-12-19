"""
Blender 5.x headless generator for refined, architectural 3D surrounding amenity models
mounted onto the Fenica Mapbox 3D map at their real GPS coordinates.

Exports 8 detailed, beveled, smooth-shaded PBR GLB models into apps/shell/public/models/amenities/:
  1. metro-station.glb   — Elevated curved-vault Metro Line 1 station, arched ribs, sleek EMU train & piers
  2. eco-park.glb        — KDL Sinh thái Hố Lang (multi-tier terrain, reflective lake, arched bridge, pagoda, layered pines)
  3. shopping-mall.glb   — Vincom / AEON / Lotte Mart (chamfered podium, vertical fins, glass atrium skylight, glowing crown)
  4. hospital.glb        — BVĐK An Phú / Columbia Asia (stepped medical tower, louver bands, cantilevered ER canopy, helipad)
  5. university.glb      — Làng ĐH QG (hipped terracotta roofs, arched colonnade portico, clock tower spire & courtyard)
  6. industrial-park.glb — KCN VSIP 1 / Sóng Thần 2 (pitched sawtooth skylights, solar arrays, cantilevered glass R&D block, gate)
  7. golf-course.glb     — Sân Golf Sông Bé (contoured emerald fairways, lake, bunker, resort clubhouse & flagstick)
  8. interchange-hub.glb — Ngã 6 An Phú (sweeping roundabout, 6 radiating avenues, landscaped island & golden twin-ring sculpture)

All models are centered at (0, 0) with plinth bottom at Z=0 (glTF Y=0).
"""

import argparse
import math
import os
import sys

import bmesh
import bpy
import mathutils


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


def make_mat(name, hex_color, roughness=0.52, metallic=0.06, alpha=1.0, emissive=0.0):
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
    if emissive > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*hex_to_linear(hex_color), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emissive
    return mat


def create_materials():
    return {
        "base": make_mat("Amenity_Base", "#162030", roughness=0.62, metallic=0.14),
        "concrete": make_mat("Amenity_Concrete", "#e5e9f0", roughness=0.62, metallic=0.04),
        "wall_warm": make_mat("Amenity_WarmWall", "#f2ece1", roughness=0.64, metallic=0.02),
        "wall_cream": make_mat("Amenity_Cream", "#faf7f2", roughness=0.58, metallic=0.02),
        "slate": make_mat("Amenity_Slate", "#2c384a", roughness=0.45, metallic=0.28),
        "steel": make_mat("Amenity_Steel", "#94a3b8", roughness=0.30, metallic=0.68),
        "glass_blue": make_mat("Amenity_GlassBlue", "#38bdf8", roughness=0.10, metallic=0.42),
        "glass_dark": make_mat("Amenity_GlassDark", "#0f4c75", roughness=0.12, metallic=0.48),
        "glass_teal": make_mat("Amenity_GlassTeal", "#2dd4bf", roughness=0.14, metallic=0.30, emissive=0.42),
        "gold": make_mat("Amenity_Gold", "#e8c674", roughness=0.26, metallic=0.76, emissive=0.28),
        "cyan_glow": make_mat("Amenity_CyanGlow", "#22d3ee", roughness=0.18, metallic=0.18, emissive=1.35),
        "amber_glow": make_mat("Amenity_AmberGlow", "#fbbf24", roughness=0.22, metallic=0.20, emissive=0.95),
        "red": make_mat("Amenity_Red", "#ef4444", roughness=0.30, metallic=0.12, emissive=0.60),
        "terracotta": make_mat("Amenity_Terracotta", "#b85535", roughness=0.56, metallic=0.03),
        "roof_dark": make_mat("Amenity_RoofDark", "#334155", roughness=0.48, metallic=0.25),
        "green_light": make_mat("Amenity_GreenLight", "#4ade80", roughness=0.62, metallic=0.0),
        "green_mid": make_mat("Amenity_GreenMid", "#22c55e", roughness=0.66, metallic=0.0),
        "green_dark": make_mat("Amenity_GreenDark", "#15803d", roughness=0.70, metallic=0.0),
        "water": make_mat("Amenity_Water", "#0284c7", roughness=0.08, metallic=0.28),
        "water_shallow": make_mat("Amenity_WaterShallow", "#38bdf8", roughness=0.10, metallic=0.22),
        "sand": make_mat("Amenity_Sand", "#f3deb0", roughness=0.78, metallic=0.0),
        "wood": make_mat("Amenity_Wood", "#8c5c36", roughness=0.56, metallic=0.0),
        "white": make_mat("Amenity_White", "#f8fafc", roughness=0.46, metallic=0.04),
        "solar": make_mat("Amenity_Solar", "#1d4ed8", roughness=0.18, metallic=0.58),
    }


class AmenityBuilder:
    def __init__(self, name, mats):
        self.name = name
        self.mats = mats
        self.mat_list = list(mats.values())
        self.mat_idx = {k: i for i, k in enumerate(mats.keys())}
        self.bm = bmesh.new()

    def _assign_mat(self, verts, mat_key):
        idx = self.mat_idx[mat_key]
        vset = set(verts)
        for f in self.bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = idx

    def box(self, mat_key, cx, cy, z0, sx, sy, sz, rot_z=0.0, rot_x=0.0, rot_y=0.0, bevel=0.0):
        mat = (
            mathutils.Matrix.Translation((cx, cy, z0 + sz * 0.5))
            @ mathutils.Matrix.Rotation(rot_z, 4, "Z")
            @ mathutils.Matrix.Rotation(rot_y, 4, "Y")
            @ mathutils.Matrix.Rotation(rot_x, 4, "X")
            @ mathutils.Matrix.Diagonal((sx, sy, sz, 1.0))
        )
        res = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        verts = res["verts"]
        if bevel > 0.0:
            vset = set(verts)
            edges = [e for e in self.bm.edges if e.verts[0] in vset and e.verts[1] in vset]
            bev = bmesh.ops.bevel(
                self.bm,
                geom=edges,
                offset=bevel,
                segments=1,
                affect="EDGES",
                clamp_overlap=True,
            )
            verts = list(set(verts) | set(bev.get("verts", [])))
        self._assign_mat(verts, mat_key)

    def cyl(self, mat_key, cx, cy, z0, r_bot, r_top, height, segs=24, smooth=False, rot_x=0.0, rot_y=0.0, rot_z=0.0):
        mat = (
            mathutils.Matrix.Translation((cx, cy, z0 + height * 0.5))
            @ mathutils.Matrix.Rotation(rot_z, 4, "Z")
            @ mathutils.Matrix.Rotation(rot_y, 4, "Y")
            @ mathutils.Matrix.Rotation(rot_x, 4, "X")
        )
        res = bmesh.ops.create_cone(
            self.bm,
            cap_ends=True,
            cap_tris=False,
            segments=segs,
            radius1=r_bot,
            radius2=r_top,
            depth=height,
            matrix=mat,
        )
        idx = self.mat_idx[mat_key]
        vset = set(res["verts"])
        for f in self.bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = idx
                f.smooth = smooth

    def sphere(self, mat_key, cx, cy, cz, r, sx=1.0, sy=1.0, sz=1.0, segs=12):
        mat = (
            mathutils.Matrix.Translation((cx, cy, cz))
            @ mathutils.Matrix.Diagonal((r * sx, r * sy, r * sz, 1.0))
        )
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=8, radius=1.0, matrix=mat)
        idx = self.mat_idx[mat_key]
        vset = set(res["verts"])
        for f in self.bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = idx
                f.smooth = True

    def hip_roof(self, mat_key, cx, cy, z0, w, d, h, inset_x=2.2, inset_y=1.6):
        """Crisp architectural hipped roof prism."""
        hw, hd = w * 0.5, d * 0.5
        tw, td = max(0.2, hw - inset_x), max(0.2, hd - inset_y)
        v0 = self.bm.verts.new((cx - hw, cy - hd, z0))
        v1 = self.bm.verts.new((cx + hw, cy - hd, z0))
        v2 = self.bm.verts.new((cx + hw, cy + hd, z0))
        v3 = self.bm.verts.new((cx - hw, cy + hd, z0))
        v4 = self.bm.verts.new((cx - tw, cy - td, z0 + h))
        v5 = self.bm.verts.new((cx + tw, cy - td, z0 + h))
        v6 = self.bm.verts.new((cx + tw, cy + td, z0 + h))
        v7 = self.bm.verts.new((cx - tw, cy + td, z0 + h))
        faces = [
            (v0, v1, v5, v4),
            (v1, v2, v6, v5),
            (v2, v3, v7, v6),
            (v3, v0, v4, v7),
            (v4, v5, v6, v7),
            (v3, v2, v1, v0),
        ]
        idx = self.mat_idx[mat_key]
        for fv in faces:
            f = self.bm.faces.new(fv)
            f.material_index = idx
            f.smooth = False

    def plinth(self, radius=18.5, accent="gold"):
        # No circular pedestal disc — amenity models sit directly on the real Mapbox ground surface.
        pass

    def tree(self, x, y, z0, scale=1.0, kind="pine"):
        self.cyl("wood", x, y, z0, 0.32 * scale, 0.20 * scale, 2.1 * scale, segs=8, smooth=True)
        if kind == "canopy":
            self.sphere("green_dark", x, y, z0 + 3.2 * scale, 2.0 * scale, 1.05, 1.05, 0.85, segs=10)
            self.sphere("green_light", x + 0.5 * scale, y - 0.3 * scale, z0 + 4.1 * scale, 1.45 * scale, 1.0, 1.0, 0.82, segs=10)
        else:
            self.cyl("green_dark", x, y, z0 + 1.5 * scale, 2.15 * scale, 0.35 * scale, 2.5 * scale, segs=12, smooth=False)
            self.cyl("green_mid", x, y, z0 + 3.0 * scale, 1.75 * scale, 0.28 * scale, 2.2 * scale, segs=12, smooth=False)
            self.cyl("green_light", x, y, z0 + 4.3 * scale, 1.2 * scale, 0.08 * scale, 1.8 * scale, segs=12, smooth=False)

    def finalize_and_export(self, filepath):
        # Drop lowest geometry directly to Z=0 so every building sits flush on the satellite map with no floating gap
        if len(self.bm.verts) > 0:
            min_z = min(v.co.z for v in self.bm.verts)
            if abs(min_z) > 1e-4:
                bmesh.ops.translate(self.bm, verts=self.bm.verts, vec=(0.0, 0.0, -min_z))
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in self.mat_list:
            mesh.materials.append(m)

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
        print(f"[amenities] Exported {self.name} -> {os.path.basename(filepath)} ({size_kb:.1f} KB, {len(mesh.polygons)} faces)")
        return obj


def build_metro_station(mats):
    b = AmenityBuilder("Amenity_MetroStation", mats)
    b.plinth(radius=19.0, accent="cyan_glow")
    # Sculpted Y-shaped viaduct piers + continuous double track guideway
    for x in (-12.5, 0.0, 12.5):
        b.box("concrete", x, 0.0, 1.5, 2.2, 4.4, 5.2, bevel=0.18)
        b.box("concrete", x, 0.0, 6.7, 3.0, 9.2, 1.2, bevel=0.15)
    b.box("slate", 0.0, 0.0, 7.9, 36.0, 12.4, 1.15, bevel=0.12)
    # Platforms + glowing safety edge strips
    b.box("concrete", 0.0, -4.6, 9.05, 31.0, 2.8, 0.55)
    b.box("concrete", 0.0, 4.6, 9.05, 31.0, 2.8, 0.55)
    b.box("cyan_glow", 0.0, -3.25, 9.35, 30.8, 0.22, 0.28)
    b.box("cyan_glow", 0.0, 3.25, 9.35, 30.8, 0.22, 0.28)
    # Sleek modern 3-car Metro Line 1 EMU train (white + blue window band + aerodynamic nose)
    for tx in (-8.2, 0.0, 8.2):
        b.box("white", tx, -1.25, 9.2, 7.7, 2.7, 3.0, bevel=0.28)
        b.box("glass_dark", tx, -1.25, 10.65, 7.82, 2.76, 0.92)
        b.box("cyan_glow", tx, -1.25, 9.95, 7.82, 2.74, 0.26)
        b.box("steel", tx, -1.25, 12.2, 5.0, 1.6, 0.32)
    # Arched vaulted steel canopy ribs + translucent teal skylight crown
    segs = 11
    span_w = 13.8
    for rx in (-13.0, -6.5, 0.0, 6.5, 13.0):
        for i in range(segs):
            t0 = i / segs
            t1 = (i + 1) / segs
            y0 = -span_w * 0.5 + span_w * t0
            y1 = -span_w * 0.5 + span_w * t1
            z0 = 15.2 + 3.6 * math.sin(math.pi * t0)
            z1 = 15.2 + 3.6 * math.sin(math.pi * t1)
            ym, zm = (y0 + y1) * 0.5, (z0 + z1) * 0.5
            seg_len = math.hypot(y1 - y0, z1 - z0) + 0.15
            ang = math.atan2(z1 - z0, y1 - y0)
            b.box("steel", rx, ym, zm - 0.25, 0.55, seg_len, 0.5, rot_x=ang)
        # Support columns
        b.cyl("slate", rx, -5.8, 9.6, 0.38, 0.32, 5.8, segs=10, smooth=True)
        b.cyl("slate", rx, 5.8, 9.6, 0.38, 0.32, 5.8, segs=10, smooth=True)
    # Curved roof deck + glowing center skylight spine
    for i in range(segs):
        t0 = i / segs
        t1 = (i + 1) / segs
        y0 = -span_w * 0.5 + span_w * t0
        y1 = -span_w * 0.5 + span_w * t1
        z0 = 15.4 + 3.6 * math.sin(math.pi * t0)
        z1 = 15.4 + 3.6 * math.sin(math.pi * t1)
        ym, zm = (y0 + y1) * 0.5, (z0 + z1) * 0.5
        seg_len = math.hypot(y1 - y0, z1 - z0) + 0.08
        ang = math.atan2(z1 - z0, y1 - y0)
        mk = "glass_teal" if 3 <= i <= 7 else "white"
        b.box(mk, 0.0, ym, zm - 0.18, 29.5, seg_len, 0.38, rot_x=ang)
    b.box("cyan_glow", 0.0, 0.0, 19.25, 22.0, 0.85, 0.35)
    # Exterior vertical elevator glass shafts
    b.box("glass_blue", -14.5, -6.2, 1.5, 2.4, 2.4, 10.5, bevel=0.08)
    b.box("slate", -14.5, -6.2, 12.0, 2.7, 2.7, 0.55)
    return b


def build_eco_park(mats):
    b = AmenityBuilder("Amenity_EcoPark", mats)
    b.plinth(radius=19.2, accent="green_light")
    # Terraced lawn base + elevated north hill behind the lake (never covering the lake basin!)
    b.cyl("green_mid", 0.0, 0.0, 1.5, 18.0, 17.5, 0.68, segs=32, smooth=True)
    b.cyl("green_light", -4.5, 6.2, 2.18, 9.2, 7.6, 0.9, segs=24, smooth=True)
    # Two-tone ecological lake carved cleanly across center-front
    b.cyl("sand", -1.8, -1.6, 2.16, 9.2, 9.0, 0.14, segs=28, smooth=True)
    b.cyl("water", -1.8, -1.6, 2.26, 8.6, 8.6, 0.22, segs=28, smooth=True)
    b.cyl("water_shallow", 4.0, 1.4, 2.26, 5.2, 5.2, 0.22, segs=24, smooth=True)
    # Arched timber footbridge rising clearly above the lake narrows
    for i in range(9):
        t = (i - 4) / 4.0
        bx = 0.6 + t * 5.0
        bz = 2.65 + (1.0 - t * t) * 1.55
        b.box("wood", bx, 0.2, bz, 0.88, 2.4, 0.28)
        b.box("wood", bx, -0.9, bz + 0.28, 0.16, 0.16, 0.82)
        b.box("wood", bx, 1.3, bz + 0.28, 0.16, 0.16, 0.82)
    # Traditional Vietnamese double-tiered lakeside pavilion on shoreline deck
    b.box("wood", 6.8, -5.8, 2.22, 7.4, 7.4, 0.52, bevel=0.1)
    for dx in (-2.8, 2.8):
        for dy in (-2.8, 2.8):
            b.cyl("wood", 6.8 + dx, -5.8 + dy, 2.74, 0.26, 0.22, 4.0, segs=10, smooth=True)
    b.hip_roof("terracotta", 6.8, -5.8, 6.74, 9.4, 9.4, 2.0, inset_x=3.0, inset_y=3.0)
    b.hip_roof("terracotta", 6.8, -5.8, 8.64, 5.0, 5.0, 1.9, inset_x=2.3, inset_y=2.3)
    b.cyl("gold", 6.8, -5.8, 10.54, 0.35, 0.08, 1.2, segs=8, smooth=True)
    # Lush mix of layered pine & rounded canopy trees around lake perimeter
    trees = [
        (-12.4, 5.2, 1.35, "pine"),
        (-8.6, 10.2, 1.15, "canopy"),
        (-3.2, 12.0, 1.28, "pine"),
        (3.8, 11.2, 1.2, "canopy"),
        (10.0, 7.8, 1.3, "pine"),
        (13.0, 0.5, 1.15, "canopy"),
        (11.8, -8.5, 1.22, "pine"),
        (-10.2, -9.8, 1.35, "pine"),
        (-13.8, -2.2, 1.08, "canopy"),
    ]
    for tx, ty, sc, kind in trees:
        z_base = 2.95 if math.hypot(tx + 4.5, ty - 6.2) < 7.2 else 2.18
        b.tree(tx, ty, z_base, sc, kind)
    return b


def build_shopping_mall(mats):
    b = AmenityBuilder("Amenity_ShoppingMall", mats)
    b.plinth(radius=19.2, accent="gold")
    # Chamfered luxury retail podium + landscaped plaza border
    b.box("wall_warm", 0.0, 0.5, 1.5, 27.0, 18.2, 9.2, bevel=0.55)
    # Vertical architectural champagne-gold facade fins along podium
    for fx in range(-11, 12, 2):
        b.box("gold", fx, -8.6, 1.5, 0.28, 0.65, 9.0)
        b.box("gold", fx, 9.6, 1.5, 0.28, 0.65, 9.0)
    # Recessed curtain-wall glass bands
    b.box("glass_dark", 0.0, 0.5, 2.8, 27.3, 14.8, 2.6)
    b.box("glass_blue", 0.0, 0.5, 6.6, 27.3, 14.8, 2.4)
    # Sculpted curved glowing entrance atrium & sweeping awning
    b.cyl("glass_teal", 0.0, -8.2, 1.5, 5.6, 5.6, 11.2, segs=24, smooth=True)
    b.cyl("gold", 0.0, -8.4, 12.6, 6.4, 6.0, 0.65, segs=24, smooth=True)
    b.cyl("white", 0.0, -9.5, 5.4, 7.2, 7.2, 0.45, segs=24, smooth=True)
    # Upper lifestyle/cinema tier with recessed glass & glowing golden crown
    b.box("wall_cream", 0.0, 1.8, 10.7, 19.8, 12.8, 6.4, bevel=0.45)
    b.box("glass_dark", 0.0, 1.8, 12.2, 20.1, 10.4, 3.3)
    for fx in (-7.5, -2.5, 2.5, 7.5):
        b.box("steel", fx, 1.8, 12.1, 0.42, 13.0, 3.5)
    b.box("gold", 0.0, 1.8, 17.1, 20.6, 13.6, 0.72, bevel=0.14)
    b.box("amber_glow", 0.0, 1.8, 17.82, 19.0, 12.0, 0.25)
    # Rooftop glass dome skylight + sleek illuminated brand pylon
    b.sphere("glass_blue", 2.0, 1.8, 18.0, 3.6, 1.4, 0.9, 0.65, segs=18)
    b.box("slate", -6.2, -5.2, 17.8, 7.8, 1.1, 3.8, bevel=0.12)
    b.box("amber_glow", -6.2, -5.82, 18.4, 6.8, 0.22, 2.6)
    return b


def build_hospital(mats):
    b = AmenityBuilder("Amenity_Hospital", mats)
    b.plinth(radius=19.0, accent="red")
    # Modern stepped clinical podium + cantilevered ER drop-off canopy
    b.box("wall_cream", 0.0, 0.0, 1.5, 25.5, 16.0, 6.5, bevel=0.45)
    b.box("glass_dark", 0.0, 0.0, 2.6, 25.8, 12.5, 2.8)
    b.box("glass_blue", 0.0, -8.2, 1.5, 10.2, 3.4, 5.2)
    b.box("white", 0.0, -9.8, 5.5, 11.4, 4.0, 0.75, bevel=0.12)
    b.box("red", 0.0, -11.75, 5.65, 10.6, 0.28, 0.45)
    # Dual wing glass inpatient tower
    b.box("white", 0.0, 0.6, 8.0, 16.5, 10.2, 14.5, bevel=0.42)
    b.box("white", 0.0, 0.6, 8.0, 10.2, 13.8, 12.5, bevel=0.35)
    for z in (9.6, 12.6, 15.6, 18.6):
        b.box("glass_dark", 0.0, 0.6, z, 16.85, 7.8, 1.75)
        b.box("steel", 0.0, 0.6, z + 1.75, 17.0, 8.2, 0.22)
    # Prominent crisp glowing red medical cross on both main facades
    for sy in (-7.0, 8.2):
        b.box("red", 0.0, sy, 13.8, 4.6, 0.45, 1.35)
        b.box("red", 0.0, sy, 12.15, 1.35, 0.45, 4.65)
    # Elevated rooftop helipad deck with glowing H marking
    b.cyl("slate", 0.0, 0.6, 22.5, 5.6, 5.4, 0.65, segs=28, smooth=True)
    b.cyl("white", 0.0, 0.6, 23.15, 4.6, 4.6, 0.14, segs=28, smooth=True)
    b.cyl("slate", 0.0, 0.6, 23.29, 4.0, 4.0, 0.12, segs=28, smooth=True)
    b.box("red", 0.0, 0.6, 23.42, 2.8, 0.55, 0.12)
    b.box("red", -1.15, 0.6, 23.42, 0.55, 2.9, 0.12)
    b.box("red", 1.15, 0.6, 23.42, 0.55, 2.9, 0.12)
    return b


def build_university(mats):
    b = AmenityBuilder("Amenity_University", mats)
    b.plinth(radius=19.2, accent="gold")
    # Campus lawn & stone courtyard plaza
    b.cyl("green_light", 0.0, 0.0, 1.5, 18.0, 17.5, 0.35, segs=32, smooth=True)
    b.box("concrete", 0.0, -5.0, 1.85, 14.0, 9.5, 0.25, bevel=0.06)
    # Main academic hall + symmetric side wings
    b.box("wall_warm", 0.0, 2.0, 1.85, 24.5, 9.6, 9.2, bevel=0.22)
    b.box("wall_warm", -9.6, -4.4, 1.85, 5.6, 9.2, 7.6, bevel=0.18)
    b.box("wall_warm", 9.6, -4.4, 1.85, 5.6, 9.2, 7.6, bevel=0.18)
    for z in (3.8, 7.3):
        b.box("glass_dark", 0.0, 2.0, z, 24.8, 7.0, 2.1)
        b.box("glass_dark", -9.6, -4.4, z, 5.9, 6.2, 1.9)
        b.box("glass_dark", 9.6, -4.4, z, 5.9, 6.2, 1.9)
    # Classical front colonnade portico & triangular pediment
    for x in (-4.8, -1.6, 1.6, 4.8):
        b.cyl("white", x, -4.0, 2.1, 0.5, 0.42, 8.2, segs=12, smooth=True)
    b.box("white", 0.0, -3.7, 10.3, 12.2, 3.2, 1.0, bevel=0.1)
    b.hip_roof("terracotta", 0.0, -3.7, 11.3, 12.4, 3.4, 1.4, inset_x=4.5, inset_y=1.4)
    # Crisp hipped terracotta roofs on main block & wings
    b.hip_roof("terracotta", 0.0, 2.0, 11.05, 26.2, 11.4, 3.1, inset_x=4.2, inset_y=4.0)
    b.hip_roof("terracotta", -9.6, -4.4, 9.45, 7.0, 10.6, 2.4, inset_x=2.6, inset_y=3.0)
    b.hip_roof("terracotta", 9.6, -4.4, 9.45, 7.0, 10.6, 2.4, inset_x=2.6, inset_y=3.0)
    # Iconic central clock tower with glowing dial & gilded spire
    b.box("white", 0.0, 2.0, 12.5, 5.0, 5.0, 7.2, bevel=0.15)
    b.cyl("amber_glow", 0.0, -0.58, 17.6, 1.25, 1.25, 0.22, segs=16, rot_x=math.pi / 2)
    b.hip_roof("gold", 0.0, 2.0, 19.7, 5.8, 5.8, 5.0, inset_x=2.7, inset_y=2.7)
    b.tree(-13.8, 7.5, 1.85, 1.15, "canopy")
    b.tree(13.8, 7.5, 1.85, 1.15, "canopy")
    return b


def build_industrial_park(mats):
    b = AmenityBuilder("Amenity_IndustrialPark", mats)
    b.plinth(radius=19.2, accent="glass_blue")
    # Main high-tech manufacturing hall with pitched sawtooth skylight bays & solar arrays
    b.box("concrete", -3.2, 1.8, 1.5, 18.2, 15.2, 7.6, bevel=0.22)
    for y in (-3.2, 1.8, 6.8):
        b.box("slate", -3.2, y, 9.1, 17.8, 3.8, 2.0, rot_x=-0.26)
        b.box("solar", -3.2, y - 0.55, 10.8, 16.6, 2.4, 0.28, rot_x=-0.26)
        b.box("glass_blue", -3.2, y + 1.55, 9.4, 16.8, 0.35, 1.25)
    # Sleek cantilevered glass R&D headquarters tower beside factory
    b.box("slate", 10.2, -1.2, 1.5, 8.2, 12.6, 5.5, bevel=0.18)
    b.box("glass_dark", 9.4, -1.2, 7.0, 9.8, 13.8, 8.2, bevel=0.25)
    for z in (9.2, 11.8):
        b.box("steel", 9.4, -1.2, z, 10.1, 14.0, 0.3)
    b.box("gold", 9.4, -1.2, 15.2, 10.2, 14.2, 0.58, bevel=0.1)
    # Clean modern VSIP-inspired entrance arch gate
    b.box("slate", -8.8, -10.8, 1.5, 1.6, 1.8, 7.0, bevel=0.1)
    b.box("slate", 4.6, -10.8, 1.5, 1.6, 1.8, 7.0, bevel=0.1)
    b.box("white", -2.1, -10.8, 8.0, 15.8, 2.2, 1.55, bevel=0.15)
    b.box("cyan_glow", -2.1, -11.95, 8.3, 12.8, 0.22, 0.85)
    return b


def build_golf_course(mats):
    b = AmenityBuilder("Amenity_GolfCourse", mats)
    b.plinth(radius=19.2, accent="green_light")
    # Sculpted contoured emerald fairways
    b.cyl("green_dark", 0.0, 0.0, 1.5, 18.2, 17.6, 0.65, segs=32, smooth=True)
    b.cyl("green_mid", -2.2, 1.4, 2.15, 12.6, 11.8, 0.72, segs=28, smooth=True)
    b.cyl("green_light", -2.2, 2.2, 2.87, 5.8, 5.4, 0.38, segs=24, smooth=True)
    # Sculpted sand bunker & reflective pond
    b.cyl("sand", 6.2, -5.8, 2.12, 4.6, 4.2, 0.28, segs=20, smooth=True)
    b.cyl("water", -8.8, -6.2, 2.12, 5.4, 5.2, 0.22, segs=24, smooth=True)
    b.cyl("water_shallow", -8.0, -5.6, 2.16, 3.0, 2.9, 0.22, segs=20, smooth=True)
    # Tall crisp golf flagstick & pennant
    b.cyl("white", -2.2, 2.2, 3.25, 0.19, 0.14, 11.2, segs=10, smooth=True)
    b.cyl("gold", -2.2, 2.2, 14.45, 0.32, 0.32, 0.35, segs=10, smooth=True)
    b.box("red", 0.5, 2.2, 11.6, 5.2, 0.2, 2.4)
    # Tropical resort clubhouse with hipped terracotta roof & veranda
    b.box("wall_warm", 8.4, 5.4, 2.15, 9.6, 6.6, 4.6, bevel=0.18)
    b.box("glass_dark", 8.4, 2.0, 2.45, 7.8, 0.35, 3.3)
    b.box("white", 8.4, 1.4, 5.8, 10.6, 2.2, 0.42)
    b.hip_roof("terracotta", 8.4, 5.4, 6.75, 11.8, 8.8, 2.4, inset_x=2.8, inset_y=2.6)
    for (tx, ty, sc, k) in [
        (-12.2, 6.2, 1.25, "canopy"),
        (-6.8, 12.2, 1.18, "pine"),
        (12.6, -3.2, 1.15, "canopy"),
        (1.0, -11.5, 1.1, "pine"),
    ]:
        b.tree(tx, ty, 2.15, sc, k)
    return b


def build_interchange_hub(mats):
    b = AmenityBuilder("Amenity_InterchangeHub", mats)
    b.plinth(radius=19.0, accent="gold")
    # Multi-lane roundabout road ring + 6 radiating avenues with golden lane medians
    b.cyl("slate", 0.0, 0.0, 1.5, 16.8, 16.8, 0.58, segs=36, smooth=True)
    for i in range(6):
        ang = i * (math.pi / 3.0)
        b.box("slate", math.cos(ang) * 11.8, math.sin(ang) * 11.8, 1.5, 11.6, 4.4, 0.62, rot_z=ang)
        b.box("amber_glow", math.cos(ang) * 12.2, math.sin(ang) * 12.2, 2.12, 9.2, 0.3, 0.14, rot_z=ang)
    # Lush landscaped green island + fountain rim
    b.cyl("green_mid", 0.0, 0.0, 2.08, 8.2, 7.6, 0.85, segs=28, smooth=True)
    b.cyl("water_shallow", 0.0, 0.0, 2.93, 5.4, 5.4, 0.25, segs=28, smooth=True)
    b.cyl("white", 0.0, 0.0, 2.93, 3.3, 2.7, 1.2, segs=20, smooth=True)
    # Iconic golden civic obelisk + interlocking halo rings
    b.cyl("gold", 0.0, 0.0, 4.13, 1.45, 0.28, 14.5, segs=12, smooth=True)
    for i in range(3):
        ang = i * (math.pi / 3.0)
        b.box("gold", 0.0, 0.0, 7.2, 9.0, 0.45, 2.2, rot_z=ang, bevel=0.12)
    b.sphere("cyan_glow", 0.0, 0.0, 19.2, 1.45, 1.0, 1.0, 1.0, segs=14)
    return b


def render_preview(obj, out_png):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 480
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    if scene.world:
        scene.world.color = (0.04, 0.07, 0.12)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    bbox = [obj.matrix_world @ mathutils.Vector(c) for c in obj.bound_box]
    xs = [v.x for v in bbox]
    ys = [v.y for v in bbox]
    zs = [v.z for v in bbox]
    cx, cy, cz = (min(xs) + max(xs)) * 0.5, (min(ys) + max(ys)) * 0.5, (min(zs) + max(zs)) * 0.5
    span = max(max(xs) - min(xs), max(ys) - min(ys), 24.0)
    cam_obj.location = (cx + span * 0.92, cy - span * 1.12, cz + span * 0.80)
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
        ("metro-station.glb", build_metro_station),
        ("eco-park.glb", build_eco_park),
        ("shopping-mall.glb", build_shopping_mall),
        ("hospital.glb", build_hospital),
        ("university.glb", build_university),
        ("industrial-park.glb", build_industrial_park),
        ("golf-course.glb", build_golf_course),
        ("interchange-hub.glb", build_interchange_hub),
    ]

    for filename, fn in specs:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        mats = create_materials()
        builder = fn(mats)
        obj = builder.finalize_and_export(os.path.join(args.out_dir, filename))
        if args.preview_dir:
            render_preview(obj, os.path.join(args.preview_dir, filename.replace(".glb", ".png")))

    print("[amenities] All 8 refined 3D amenity models exported successfully.")


if __name__ == "__main__":
    main()
