"""
Blender 5.x headless pipeline for Fenica VR 360°.

Produces:
  1. A cleaned, repaired, stray-road-trimmed, floor-sliced raw GLB (23 named nodes:
     Floor_01..Floor_12, Floor_12A, Floor_14..Floor_22, Roof) preserving the exact original
     world coordinates so `packages/data-fenica/src/reality-scenes.json` stays aligned.
     Repairs SketchUp export defects:
       - Removes exact duplicate/stacked coplanar triangles (eliminates z-fighting).
       - Completes missing diagonal wall-pier triangles on all 4 sides of the podium (T1-T2).
       - Adds recessed tinted architectural glass backing inside T1-T2 Block A & B so windows
         never show hollow voids.
       - Lifts dead pure-black (#000000) palette/glass swatches to rich dark slate-blue glass.
     (Follow with `gltf-transform optimize --compress meshopt --no-join --no-flatten --no-simplify --texture-compress false`.)
  2. A centered, decimated, tabletop-scale USDZ (`project.usdz`, ~0.72m wide with dark-navy
     pedestal and 4-sided thin gold perimeter trim) with JPEG/PNG textures packed inside for
     iPhone Safari AR Quick Look.
"""

import argparse
import os
import shutil
import sys
import tempfile
import zipfile

import bmesh
import bpy
import mathutils

# Tight architectural site bounds in Blender world space (Z-up) — trims the 2,300-unit stray road strip
SITE_X_MIN = 240.0
SITE_X_MAX = 1390.0
SITE_Y_MIN = 130.0
SITE_Y_MAX = 595.0
SITE_Z_MIN = -10.0

# Exact Z-level floor bands measured from Mesh_4 vertex density peaks (10 units ~= 1 meter)
FLOOR_BANDS = [
    ("Floor_01", -20.0, 54.0),
    ("Floor_02", 54.0, 88.0),
    ("Floor_03", 88.0, 121.0),
    ("Floor_04", 121.0, 154.0),
    ("Floor_05", 154.0, 187.0),
    ("Floor_06", 187.0, 220.0),
    ("Floor_07", 220.0, 253.0),
    ("Floor_08", 253.0, 286.0),
    ("Floor_09", 286.0, 319.0),
    ("Floor_10", 319.0, 352.0),
    ("Floor_11", 352.0, 385.0),
    ("Floor_12", 385.0, 418.0),
    ("Floor_12A", 418.0, 451.0),
    ("Floor_14", 451.0, 484.0),
    ("Floor_15", 484.0, 517.0),
    ("Floor_16", 517.0, 550.0),
    ("Floor_17", 550.0, 583.0),
    ("Floor_18", 583.0, 616.0),
    ("Floor_19", 616.0, 649.0),
    ("Floor_20", 649.0, 682.0),
    ("Floor_21", 682.0, 715.0),
    ("Floor_22", 715.0, 752.0),
    ("Roof", 752.0, 900.0),
]

# Recessed L-shaped interior glass backing boxes (strictly inset inside the solid tower walls
# so they never poke into the open playground, pool deck, or curved driveway ramp).
# Each tuple: (name, x_min, x_max, y_min, y_max)
PODIUM_GLASS_CORES = [
    ("BlockA_West", 374.0, 480.0, 210.0, 500.0),
    ("BlockA_North", 476.0, 758.0, 420.0, 500.0),
    ("BlockB_South", 950.0, 1342.0, 258.0, 356.0),
    ("BlockB_East", 1242.0, 1342.0, 352.0, 514.0),
]


def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--out-glb", required=True)
    parser.add_argument("--out-usdz", required=True)
    parser.add_argument("--preview-dir", default="")
    parser.add_argument("--out-blend", default="")
    parser.add_argument("--usdz-ratio", type=float, default=0.14)
    return parser.parse_args(argv)


def hex_to_linear(hex_str):
    c = hex_str.lstrip("#")
    return tuple((int(c[i : i + 2], 16) / 255.0) ** 2.2 for i in (0, 2, 4))


def upgrade_palette_and_materials():
    """Normalize SketchUp PBR materials and lift pure-black window pixels to dark slate-blue glass."""
    # Lift dead pure-black (#000000..#0a0a0a) pixels in PaletteBaseColor to rich dark slate-blue glass
    pal = bpy.data.images.get("PaletteBaseColor")
    if pal and pal.size[0] > 0:
        px = list(pal.pixels)
        lifted = 0
        # Target sRGB #1c3144 -> linear approx
        tr, tg, tb = 0.11, 0.19, 0.27
        for i in range(0, len(px), 4):
            if px[i] < 0.035 and px[i + 1] < 0.035 and px[i + 2] < 0.035:
                px[i] = tr
                px[i + 1] = tg
                px[i + 2] = tb
                lifted += 1
        if lifted:
            pal.pixels[:] = px
            pal.update()
            print(f"[blender] Lifted {lifted} pure-black pixels in PaletteBaseColor to slate-blue glass")

    for mat in bpy.data.materials:
        mat.use_backface_culling = False
        nt = getattr(mat, "node_tree", None)
        if not nt:
            continue
        lname = mat.name.lower()
        for node in nt.nodes:
            if node.type != "BSDF_PRINCIPLED":
                continue
            bc = node.inputs.get("Base Color")
            metallic = node.inputs.get("Metallic")
            roughness = node.inputs.get("Roughness")
            is_road = "blacktop" in lname or "asphalt" in lname or "charcoal" in lname
            is_glass = any(k in lname for k in ("glass", "kinh", "k_nh", "mirror", "window"))

            if is_glass:
                if metallic and not metallic.is_linked:
                    metallic.default_value = 0.28
                if roughness and not roughness.is_linked:
                    roughness.default_value = 0.14
            else:
                if metallic and not metallic.is_linked:
                    metallic.default_value = min(float(metallic.default_value), 0.08)
                if roughness and not roughness.is_linked:
                    roughness.default_value = max(float(roughness.default_value), 0.48)

            # Lift pitch-black solid materials (non-road) so storefront panels never render dead black
            if bc and not bc.is_linked and not is_road:
                r, g, b = bc.default_value[0], bc.default_value[1], bc.default_value[2]
                if max(r, g, b) < 0.025:
                    bc.default_value = (*hex_to_linear("#1d3247"), 1.0)
                    if roughness and not roughness.is_linked:
                        roughness.default_value = 0.18


def create_arch_glass_material(name="Fenica_Podium_Glass"):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = False
    glass_rgba = (*hex_to_linear("#1d3348"), 1.0)
    mat.diffuse_color = glass_rgba
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = glass_rgba
    bsdf.inputs["Roughness"].default_value = 0.16
    bsdf.inputs["Metallic"].default_value = 0.22
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*hex_to_linear("#3b3022"), 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.14
    return mat


def clip_bmesh_to_box(bm, xmin, xmax, ymin, ymax, zmin):
    planes = [
        ((xmin, 0.0, 0.0), (-1.0, 0.0, 0.0)),
        ((xmax, 0.0, 0.0), (1.0, 0.0, 0.0)),
        ((0.0, ymin, 0.0), (0.0, -1.0, 0.0)),
        ((0.0, ymax, 0.0), (0.0, 1.0, 0.0)),
        ((0.0, 0.0, zmin), (0.0, 0.0, -1.0)),
    ]
    for co, no in planes:
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        if not geom:
            break
        bmesh.ops.bisect_plane(
            bm,
            geom=geom,
            plane_co=co,
            plane_no=no,
            clear_outer=True,
            clear_inner=False,
            dist=1e-4,
        )


def delete_loose(bm):
    le = [e for e in bm.edges if not e.link_faces]
    if le:
        bmesh.ops.delete(bm, geom=le, context="EDGES")
    lv = [v for v in bm.verts if not v.link_faces and not v.link_edges]
    if lv:
        bmesh.ops.delete(bm, geom=lv, context="VERTS")


def deduplicate_coplanar_faces(bm):
    """Remove exact stacked duplicate faces (same rounded vertex positions) to stop z-fighting."""
    seen = set()
    dup_faces = []
    for f in bm.faces:
        key = tuple(sorted((round(v.co.x, 1), round(v.co.y, 1), round(v.co.z, 1)) for v in f.verts))
        if key in seen:
            dup_faces.append(f)
        else:
            seen.add(key)
    if dup_faces:
        bmesh.ops.delete(bm, geom=dup_faces, context="FACES")
    print(f"[blender] Removed {len(dup_faces)} duplicate stacked faces")


def repair_missing_podium_wall_quads(bm, materials):
    """
    SketchUp -> glTF export dropped the bottom half-triangles of rectangular podium (T1-T2)
    wall piers between storefronts, leaving upside-down V and diagonal right-triangle holes.
    Detects every incomplete axis-aligned vertical wall triangle in Z in [-4, 92] and appends
    the missing complementary triangle(s) to close each pier into a clean rectangle.
    """
    uv_layer = bm.loops.layers.uv.active
    palette_indices = {i for i, m in enumerate(materials) if m and "palette" in m.name.lower()}
    if not palette_indices:
        return

    # Track already-existing axis-aligned vertical triangles by rounded rectangle + half tag
    existing_quads = set()
    candidates = []

    for f in bm.faces:
        if f.material_index not in palette_indices or len(f.verts) != 3:
            continue
        coords = [v.co for v in f.verts]
        zs = [c.z for c in coords]
        z_min, z_max = min(zs), max(zs)
        if z_max > 92.0 or z_min < -4.0:
            continue
        dz = z_max - z_min
        if dz < 16.0 or dz > 58.0:
            continue

        n = f.normal
        if n.length < 1e-6:
            continue
        if abs(n.y) > 0.985:
            axis = "Y"
            plane_v = sum(c.y for c in coords) / 3.0
            us = [c.x for c in coords]
        elif abs(n.x) > 0.985:
            axis = "X"
            plane_v = sum(c.x for c in coords) / 3.0
            us = [c.y for c in coords]
        else:
            continue

        u_min, u_max = min(us), max(us)
        du = u_max - u_min
        if du < 2.5 or du > 140.0:
            continue

        top_cnt = sum(1 for z in zs if abs(z - z_max) < 0.6)
        bot_cnt = sum(1 for z in zs if abs(z - z_min) < 0.6)
        if not (top_cnt == 2 or bot_cnt == 2):
            continue

        # Record the 2D UV sample from the first loop (palette color is uniform across the face)
        uv_sample = tuple(f.loops[0][uv_layer].uv) if uv_layer else (0.5, 0.5)
        rect_key = (axis, round(plane_v, 1), round(u_min, 1), round(u_max, 1), round(z_min, 1), round(z_max, 1))
        candidates.append((rect_key, axis, plane_v, u_min, u_max, z_min, z_max, top_cnt, bot_cnt, f.material_index, uv_sample, n.copy(), us, zs))

    # Group candidates by exact rectangle key
    from collections import defaultdict
    by_rect = defaultdict(list)
    for item in candidates:
        by_rect[item[0]].append(item)

    added_quads = 0
    for rect_key, items in by_rect.items():
        has_top = any(it[7] == 2 for it in items)
        has_bot = any(it[8] == 2 for it in items)
        # Skip rectangles that already have BOTH top and bottom corner-aligned right triangles
        if has_top and has_bot:
            continue
        _, axis, plane_v, u_min, u_max, z_min, z_max, _, _, mat_idx, uv_sample, n, us, zs = items[0]

        # Build the 4 corners of the complete rectangle (slightly offset 0.02 inward only if needed;
        # here exact plane_v matches the existing triangle seamlessly)
        def make_pt(u, z):
            if axis == "Y":
                return (u, plane_v, z)
            return (plane_v, u, z)

        pts = [
            make_pt(u_min, z_min),
            make_pt(u_max, z_min),
            make_pt(u_max, z_max),
            make_pt(u_min, z_max),
        ]
        # Only add the 2 missing triangles (skip if identical to existing)
        bvs = [bm.verts.new(p) for p in pts]
        tri_specs = [(bvs[0], bvs[1], bvs[2]), (bvs[0], bvs[2], bvs[3])]
        # Ensure we don't duplicate an exact triangle already in bm
        existing_tri_keys = set()
        for it in items:
            eus, ezs = it[12], it[13]
            existing_tri_keys.add(tuple(sorted((round(eus[k], 1), round(ezs[k], 1)) for k in range(3))))

        for tv in tri_specs:
            if axis == "Y":
                tk = tuple(sorted((round(v.co.x, 1), round(v.co.z, 1)) for v in tv))
            else:
                tk = tuple(sorted((round(v.co.y, 1), round(v.co.z, 1)) for v in tv))
            if tk in existing_tri_keys:
                continue
            try:
                nf = bm.faces.new(tv)
                nf.material_index = mat_idx
                if uv_layer:
                    for loop in nf.loops:
                        loop[uv_layer].uv = uv_sample
                added_quads += 1
            except ValueError:
                pass

    print(f"[blender] Repaired podium missing wall piers: added {added_quads} complementary triangles across {len(by_rect)} wall rects")


def add_podium_glass_boxes_to_mesh(mesh, z_lo, z_hi, glass_mat):
    """Append clean recessed dark tinted glass core boxes inside Block A & B podium."""
    mat_idx = None
    for i, m in enumerate(mesh.materials):
        if m == glass_mat:
            mat_idx = i
            break
    if mat_idx is None:
        mesh.materials.append(glass_mat)
        mat_idx = len(mesh.materials) - 1

    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.active
    for _, x0, x1, y0, y1 in PODIUM_GLASS_CORES:
        cx = (x0 + x1) * 0.5
        cy = (y0 + y1) * 0.5
        cz = (z_lo + z_hi) * 0.5
        sx = x1 - x0
        sy = y1 - y0
        sz = z_hi - z_lo
        ret = bmesh.ops.create_cube(bm, size=1.0)
        for v in ret["verts"]:
            v.co.x = v.co.x * sx + cx
            v.co.y = v.co.y * sy + cy
            v.co.z = v.co.z * sz + cz
        for v in ret["verts"]:
            for f in v.link_faces:
                f.material_index = mat_idx
                if uv_layer:
                    for loop in f.loops:
                        loop[uv_layer].uv = (0.5, 0.5)
    bm.to_mesh(mesh)
    bm.free()
    set_flat_shading(mesh)


def set_flat_shading(mesh):
    n = len(mesh.polygons)
    if n:
        mesh.polygons.foreach_set("use_smooth", [False] * n)
    mesh.update()


def join_and_clean_all_meshes():
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    master = bpy.context.view_layer.objects.active
    master.name = "Fenica_Master"
    print(f"[blender] Joined master: {len(master.data.vertices)} verts, {len(master.data.polygons)} polys, {len(master.data.materials)} mats")

    bm = bmesh.new()
    bm.from_mesh(master.data)

    clip_bmesh_to_box(bm, SITE_X_MIN, SITE_X_MAX, SITE_Y_MIN, SITE_Y_MAX, SITE_Z_MIN)
    deduplicate_coplanar_faces(bm)
    repair_missing_podium_wall_quads(bm, master.data.materials)

    zero_faces = [f for f in bm.faces if f.calc_area() < 1e-6]
    if zero_faces:
        bmesh.ops.delete(bm, geom=zero_faces, context="FACES")
    delete_loose(bm)

    bm.to_mesh(master.data)
    bm.free()
    set_flat_shading(master.data)
    print(f"[blender] After trim, dedup & podium repair: {len(master.data.vertices)} verts, {len(master.data.polygons)} polys")
    return master


def slice_master_into_floors(master, glass_mat):
    sliced_data = master.data.copy()
    cut_zs = sorted({z_lo for _, z_lo, _ in FLOOR_BANDS if z_lo > SITE_Z_MIN})
    bm = bmesh.new()
    bm.from_mesh(sliced_data)
    for z in cut_zs:
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        bmesh.ops.bisect_plane(
            bm,
            geom=geom,
            plane_co=(0.0, 0.0, z),
            plane_no=(0.0, 0.0, 1.0),
            clear_inner=False,
            clear_outer=False,
            dist=1e-4,
        )
    bm.to_mesh(sliced_data)
    bm.free()
    set_flat_shading(sliced_data)
    print(f"[blender] After {len(cut_zs)} horizontal floor cuts: {len(sliced_data.vertices)} verts, {len(sliced_data.polygons)} polys")

    created = []
    col = bpy.context.scene.collection
    for band_name, z_lo, z_hi in FLOOR_BANDS:
        me_copy = sliced_data.copy()
        obj = bpy.data.objects.new(band_name, me_copy)
        col.objects.link(obj)

        sbm = bmesh.new()
        sbm.from_mesh(me_copy)
        drop_faces = []
        for f in sbm.faces:
            cz = f.calc_center_median().z
            if band_name == "Roof":
                keep = cz >= z_lo
            elif band_name == "Floor_01":
                keep = cz < z_hi
            else:
                keep = z_lo <= cz < z_hi
            if not keep:
                drop_faces.append(f)

        if drop_faces:
            bmesh.ops.delete(sbm, geom=drop_faces, context="FACES")
        delete_loose(sbm)

        if len(sbm.faces) == 0:
            sbm.free()
            bpy.data.objects.remove(obj, do_unlink=True)
            bpy.data.meshes.remove(me_copy, do_unlink=True)
            continue

        sbm.to_mesh(me_copy)
        sbm.free()
        set_flat_shading(me_copy)

        # Add recessed tinted glass interior backing inside T1 & T2 podium so windows aren't hollow
        if band_name == "Floor_01":
            add_podium_glass_boxes_to_mesh(me_copy, 2.0, 52.5, glass_mat)
        elif band_name == "Floor_02":
            add_podium_glass_boxes_to_mesh(me_copy, 55.0, 86.0, glass_mat)

        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.material_slot_remove_unused()
        created.append(obj)
        print(f"  {band_name:10s}: {len(me_copy.polygons):6d} polys, {len(me_copy.materials):2d} mats")

    bpy.data.meshes.remove(sliced_data, do_unlink=True)
    return created


def make_plinth_objects(width_m, depth_m, plinth_h=0.016):
    """Sleek dark-navy tabletop pedestal with 4 thin gold perimeter trim bars (top stays dark navy)."""
    def make_mat(name, color_hex, roughness, metallic):
        mat = bpy.data.materials.new(name)
        rgba = (*hex_to_linear(color_hex), 1.0)
        mat.diffuse_color = rgba
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        return mat

    def add_box(name, sx, sy, sz, loc, mat):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        obj = bpy.context.active_object
        obj.name = name
        obj.scale = (sx, sy, sz)
        bpy.ops.object.transform_apply(scale=True)
        obj.data.materials.append(mat)
        return obj

    navy_mat = make_mat("AR_Plinth_Navy_Mat", "#0a1524", 0.62, 0.12)
    gold_mat = make_mat("AR_Plinth_Gold_Mat", "#d4ae6f", 0.28, 0.72)

    bw = width_m + 0.056
    bd = depth_m + 0.056
    rim_t = 0.0045
    rim_h = 0.0032
    rim_z = plinth_h - rim_h * 0.4

    base = add_box("AR_Plinth_Base", bw, bd, plinth_h, (0.0, 0.0, plinth_h * 0.5), navy_mat)
    r_front = add_box("AR_Plinth_Rim_F", bw + rim_t, rim_t, rim_h, (0.0, -bd * 0.5, rim_z), gold_mat)
    r_back = add_box("AR_Plinth_Rim_B", bw + rim_t, rim_t, rim_h, (0.0, bd * 0.5, rim_z), gold_mat)
    r_left = add_box("AR_Plinth_Rim_L", rim_t, bd + rim_t, rim_h, (-bw * 0.5, 0.0, rim_z), gold_mat)
    r_right = add_box("AR_Plinth_Rim_R", rim_t, bd + rim_t, rim_h, (bw * 0.5, 0.0, rim_z), gold_mat)
    return [base, r_front, r_back, r_left, r_right]


def convert_textures_to_disk_jpeg(temp_tex_dir):
    os.makedirs(temp_tex_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = 80
    written = 0
    for idx, img in enumerate(list(bpy.data.images)):
        if img.size[0] == 0 or img.size[1] == 0:
            continue
        w, h = img.size
        is_palette = "palette" in img.name.lower() or h <= 8
        if not is_palette and max(w, h) > 512:
            scale = 512.0 / max(w, h)
            img.scale(max(1, int(w * scale)), max(1, int(h * scale)))

        ext = "png" if is_palette else "jpg"
        fmt = "PNG" if is_palette else "JPEG"
        out_path = os.path.join(temp_tex_dir, f"tex_{idx:03d}.{ext}")
        scene.render.image_settings.file_format = fmt
        try:
            img.save_render(out_path, scene=scene)
            if img.packed_file is not None:
                img.unpack(method="REMOVE")
            img.filepath = out_path
            img.filepath_raw = out_path
            img.file_format = fmt
            img.reload()
            written += 1
        except Exception as e:
            print(f"[blender] warn converting {img.name}: {e}")
    print(f"[blender] Converted {written} textures to disk JPEG/PNG for USDZ")


def export_usdz_tabletop(master, glass_mat, out_usdz, ratio=0.15):
    ar_mesh = master.data.copy()
    add_podium_glass_boxes_to_mesh(ar_mesh, 2.0, 86.0, glass_mat)
    ar_obj = bpy.data.objects.new("Fenica_AR_Building", ar_mesh)
    bpy.context.scene.collection.objects.link(ar_obj)

    xs = [v.co.x for v in ar_mesh.vertices]
    ys = [v.co.y for v in ar_mesh.vertices]
    zs = [v.co.z for v in ar_mesh.vertices]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    zmin = min(zs)
    span_x = max(xs) - min(xs)
    span_y = max(ys) - min(ys)

    target_width_m = 0.72
    scale_factor = target_width_m / span_x
    plinth_h = 0.016

    for v in ar_mesh.vertices:
        v.co.x = (v.co.x - cx) * scale_factor
        v.co.y = (v.co.y - cy) * scale_factor
        v.co.z = (v.co.z - zmin) * scale_factor + plinth_h
    ar_mesh.update()

    bpy.ops.object.select_all(action="DESELECT")
    ar_obj.select_set(True)
    bpy.context.view_layer.objects.active = ar_obj
    mod = ar_obj.modifiers.new(name="Decimate", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)

    bm = bmesh.new()
    bm.from_mesh(ar_mesh)
    delete_loose(bm)
    bm.to_mesh(ar_mesh)
    bm.free()
    set_flat_shading(ar_mesh)
    print(f"[blender] AR decimated building: {len(ar_mesh.vertices)} verts, {len(ar_mesh.polygons)} polys (scale={scale_factor:.6f})")

    plinth_objs = make_plinth_objects(span_x * scale_factor, span_y * scale_factor, plinth_h)

    temp_tex_dir = tempfile.mkdtemp(prefix="fenica_usdz_tex_")
    convert_textures_to_disk_jpeg(temp_tex_dir)
    bpy.ops.object.select_all(action="DESELECT")
    ar_obj.select_set(True)
    for p in plinth_objs:
        p.select_set(True)
    bpy.context.view_layer.objects.active = ar_obj

    os.makedirs(os.path.dirname(os.path.abspath(out_usdz)), exist_ok=True)
    bpy.ops.wm.usd_export(
        filepath=out_usdz,
        selected_objects_only=True,
        export_materials=True,
        export_textures_mode="NEW",
        overwrite_textures=True,
        generate_preview_surface=True,
        relative_paths=True,
        export_uvmaps=True,
        export_normals=True,
    )
    size_mb = os.path.getsize(out_usdz) / (1024 * 1024)
    with zipfile.ZipFile(out_usdz, "r") as zf:
        names = zf.namelist()
        tex_count = sum(1 for n in names if n.lower().endswith((".jpg", ".jpeg", ".png")))
    print(f"[blender] Exported USDZ: {out_usdz} ({size_mb:.2f} MB, {len(names)} entries, {tex_count} textures)")

    return [ar_obj] + plinth_objs, temp_tex_dir


def render_previews(preview_dir, floor_objs, ar_objs):
    os.makedirs(preview_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 750

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    def shoot(filename, target, pos, clip_start=15.0, clip_end=12000.0):
        cam_data.clip_start = clip_start
        cam_data.clip_end = clip_end
        cam.location = mathutils.Vector(pos)
        cam.rotation_euler = (mathutils.Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(preview_dir, filename)
        bpy.ops.render.render(write_still=True)

    for o in ar_objs:
        o.hide_render = True
    for o in floor_objs:
        o.hide_render = False
    shoot("repaired_iso.png", (818, 365, 360), (818 + 1450, 365 - 1650, 960))
    shoot("repaired_rear_iso.png", (818, 365, 360), (818 - 1400, 365 + 1600, 920))
    shoot("repaired_podium_left.png", (460, 210, 42), (380, -40, 85))
    shoot("repaired_podium_right.png", (1200, 235, 42), (1260, -20, 85))
    shoot("repaired_podium_left_side.png", (360, 360, 42), (80, 360, 85))
    shoot("repaired_podium_right_side.png", (1360, 390, 42), (1640, 390, 85))
    shoot("repaired_podium_back_a.png", (560, 520, 42), (560, 800, 85))
    shoot("repaired_podium_back_b.png", (1140, 550, 42), (1140, 830, 85))

    for i, (name, _, _) in enumerate(FLOOR_BANDS):
        o = bpy.data.objects.get(name)
        if o:
            o.hide_render = i > 9
    shoot("repaired_slice10.png", (818, 365, 200), (818 + 1100, 365 - 1350, 1080))

    for o in floor_objs:
        o.hide_render = True
    for o in ar_objs:
        o.hide_render = False
    shoot("repaired_ar_tabletop.png", (0.0, 0.0, 0.25), (1.02, -1.22, 0.78), clip_start=0.05, clip_end=100.0)


def main():
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    print(f"[blender] Importing {args.input}...")
    bpy.ops.import_scene.gltf(filepath=args.input)

    upgrade_palette_and_materials()
    glass_mat = create_arch_glass_material()
    # Replace broken dead-black/placeholder storefront window material (M_0003_DeepPink on T2 front)
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        for slot in o.material_slots:
            if slot.material and slot.material.name in ("M_0003_DeepPink", "_5"):
                slot.material = glass_mat

    master = join_and_clean_all_meshes()
    floor_objs = slice_master_into_floors(master, glass_mat)

    bpy.ops.object.select_all(action="DESELECT")
    for o in floor_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = floor_objs[0]
    os.makedirs(os.path.dirname(os.path.abspath(args.out_glb)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=args.out_glb,
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_texcoords=True,
        export_normals=True,
    )
    print(f"[blender] Exported raw sliced GLB: {args.out_glb} ({os.path.getsize(args.out_glb)/1048576:.2f} MB)")

    ar_objs, temp_tex_dir = export_usdz_tabletop(master, glass_mat, args.out_usdz, ratio=args.usdz_ratio)

    try:
        master_mesh = master.data
        bpy.data.objects.remove(master, do_unlink=True)
        bpy.data.meshes.remove(master_mesh, do_unlink=True)

        if args.preview_dir:
            render_previews(args.preview_dir, floor_objs, ar_objs)

        if args.out_blend:
            bpy.ops.wm.save_as_mainfile(filepath=args.out_blend)
            print(f"[blender] Saved blend: {args.out_blend}")
    finally:
        shutil.rmtree(temp_tex_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
