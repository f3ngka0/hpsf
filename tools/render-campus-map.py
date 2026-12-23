import json
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
LAYERS = os.path.join(ROOT, '.tmp', 'map-layers')
OUT_ASSETS = os.path.join(ROOT, 'assets')

with open(os.path.join(LAYERS, 'meta.json'), 'r', encoding='utf-8') as f:
    meta = json.load(f)

W, H = meta['W'], meta['H']
X0, Z0, PPM = meta['X0'], meta['Z0'], meta['PPM']
PG_W, PG_H = meta['PG_W'], meta['PG_H']

def load_u8(name, shape=(H, W)):
    return np.fromfile(os.path.join(LAYERS, name), dtype=np.uint8).reshape(shape)

def load_f32(name, shape=(H, W)):
    return np.fromfile(os.path.join(LAYERS, name), dtype=np.float32).reshape(shape)

campus_mask = load_u8('campusMask.bin')
ground_id = load_u8('groundId.bin')
water_mask = load_u8('waterMask.bin')
lotus_mask = load_u8('lotusMask.bin')
bridge_mask = load_u8('bridgeMask.bin')
bld_id = load_u8('bldId.bin')
bld_h = load_f32('bldH.bin')

tree_grid = load_u8('plantTreeGrid.bin', (PG_H, PG_W))
palm_grid = load_u8('plantPalmGrid.bin', (PG_H, PG_W))
shrub_grid = load_u8('plantShrubGrid.bin', (PG_H, PG_W))
flower_grid = load_u8('plantFlowerGrid.bin', (PG_H, PG_W))

def morph_close(mask_bool, k=5):
    im = Image.fromarray(mask_bool.astype(np.uint8) * 255)
    im = im.filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.MinFilter(k))
    return np.array(im) > 127

def morph_open(mask_bool, k=5):
    im = Image.fromarray(mask_bool.astype(np.uint8) * 255)
    im = im.filter(ImageFilter.MinFilter(k)).filter(ImageFilter.MaxFilter(k))
    return np.array(im) > 127

# Softly expanded campus clip mask so ZERO off-campus filler ever leaks
campus_soft = np.array(Image.fromarray(campus_mask * 255).filter(ImageFilter.MaxFilter(29))) > 127
campus_smooth = morph_close(campus_mask > 0, 15)

# Clean water
water_clean = morph_close(water_mask > 0, 5)

# Clean buildings (inside campus only, no tiny roof specks)
bld_raw = (bld_id > 0) & campus_soft
bld_clean = morph_open(morph_close(bld_raw, 5), 5)
bld_id_clean = np.where(bld_clean, bld_id, 0).astype(np.uint8)
zero_in = bld_clean & (bld_id_clean == 0)
if zero_in.any():
    dil = np.array(Image.fromarray(bld_id_clean).filter(ImageFilter.MaxFilter(7)))
    bld_id_clean[zero_in] = np.where(dil[zero_in] > 0, dil[zero_in], 1)

bld_h_clean = np.where(bld_clean, np.maximum(bld_h, 4.0), 0.0)
bld_h_fill = np.array(Image.fromarray((np.clip(bld_h_clean, 0, 40) * 6).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)), dtype=np.float32) / 6.0
bld_h_clean = np.where(bld_clean, np.where(bld_h_clean > 0.5, bld_h_clean, bld_h_fill), 0.0)

# Clean bridges over water
water_near = np.array(Image.fromarray(water_clean.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(11))) > 127
bridge_clean = morph_close((bridge_mask > 0) & water_near, 3)

# ==============================================================================
# PLANT-DERIVED ORGANIC GREEN LAWNS & TIDY BOTANICAL CANOPIES!
# Zero CAD green polygons: every green lawn grows organically around real plants!
# ==============================================================================
campus_1m = np.array(Image.fromarray(campus_soft.astype(np.uint8) * 255).resize((PG_W, PG_H), Image.Resampling.BILINEAR)) > 127
water_1m = np.array(Image.fromarray(water_clean.astype(np.uint8) * 255).resize((PG_W, PG_H), Image.Resampling.BILINEAR)) > 127
bld_1m = np.array(Image.fromarray(bld_clean.astype(np.uint8) * 255).resize((PG_W, PG_H), Image.Resampling.BILINEAR)) > 127

# Any real plant occupancy at 1m resolution (clipped inside campus & out of water)
any_plant_1m = ((tree_grid > 0) | (palm_grid > 0) | (shrub_grid > 0) | (flower_grid > 0)) & campus_1m & (~water_1m)
dense_tree_1m = (tree_grid > 0) & campus_1m & (~water_1m)

# Organic green lawn field: Gaussian blur of real plant positions -> smooth rounded lawn halos!
plant_blur_im = Image.fromarray((any_plant_1m.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=4.2))
plant_blur_hi = np.array(plant_blur_im.resize((W, H), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0

# Deeper grove/understory lawn where trees are denser
grove_blur_im = Image.fromarray((dense_tree_1m.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=3.5))
grove_blur_hi = np.array(grove_blur_im.resize((W, H), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0

# Clean rounded shrub beds (tight blur around real shrubs & flowerbeds)
shrub_1m = ((shrub_grid > 0) | (flower_grid > 0)) & campus_1m & (~water_1m) & (~bld_1m)
shrub_blur_hi = np.array(
    Image.fromarray((shrub_1m.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=1.3)).resize((W, H), Image.Resampling.BILINEAR),
    dtype=np.float32
) / 255.0

# Sample clean, well-spaced illustrated tree & palm crowns from the real 1m grids!
def sample_crowns(grid, min_spacing_m, min_r_m, max_r_m, seed):
    rng = np.random.default_rng(seed)
    ys, xs = np.where((grid > 0) & campus_1m & (~water_1m) & (~bld_1m))
    if len(xs) == 0:
        return []
    # Sort by height/density descending with tiny jitter so tallest real crowns anchor first
    vals = grid[ys, xs].astype(np.float32) + rng.uniform(0, 6.0, size=len(xs))
    order = np.argsort(-vals)
    chosen = []
    # Spatial hash for O(1) spacing check
    cell = max(1.0, min_spacing_m)
    buckets = {}
    d2_min = min_spacing_m * min_spacing_m
    for idx in order:
        x = float(xs[idx]) + 0.5
        y = float(ys[idx]) + 0.5
        bx, by = int(x // cell), int(y // cell)
        ok = True
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                for cx, cy, _ in buckets.get((bx + ox, by + oy), ()):
                    if (x - cx) ** 2 + (y - cy) ** 2 < d2_min:
                        ok = False
                        break
                if not ok:
                    break
            if not ok:
                break
        if ok:
            h_m = float(grid[ys[idx], xs[idx]]) / 10.0
            r_m = max(min_r_m, min(max_r_m, min_r_m + h_m * 0.22 + rng.uniform(-0.25, 0.35)))
            tone = int(rng.integers(0, 3))
            item = (x, y, r_m, tone)
            chosen.append(item)
            buckets.setdefault((bx, by), []).append((x, y, r_m))
    return chosen

palms_sampled = sample_crowns(palm_grid, 4.4, 2.0, 3.1, 101)
trees_sampled = sample_crowns(tree_grid, 5.2, 2.3, 4.4, 202)
flowers_sampled = sample_crowns(flower_grid, 4.0, 1.1, 1.8, 303)
print(f'Sampled clean botanicals: {len(trees_sampled)} trees, {len(palms_sampled)} palms, {len(flowers_sampled)} flower accents')

# Shoreline distance field inside water
def shoreline_depth(wmask):
    dist = np.zeros((H, W), dtype=np.float32)
    cur = wmask.copy()
    for step in range(1, 28):
        er = cur.copy()
        er[1:, :] &= cur[:-1, :]
        er[:-1, :] &= cur[1:, :]
        er[:, 1:] &= cur[:, :-1]
        er[:, :-1] &= cur[:, 1:]
        rim = cur & (~er)
        dist[rim] = step
        cur = er
        if not cur.any():
            break
    dist[cur] = 28.0
    return dist

water_depth = shoreline_depth(water_clean)

# Crisp 2px outer outline around each building silhouette
bld_er = np.array(Image.fromarray(bld_clean.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(5))) > 127
bld_outline = bld_clean & (~bld_er)

# Soft 2.5D architectural drop shadow
def build_shadow():
    sh = np.zeros((H, W), dtype=np.float32)
    tiers = [(2.0, 6.5, 5, 6, 0.20), (6.5, 13.0, 9, 11, 0.25), (13.0, 60.0, 14, 17, 0.29)]
    for hmin, hmax, dx, dy, s in tiers:
        m = bld_clean & (bld_h_clean >= hmin) & (bld_h_clean < hmax)
        if not m.any():
            continue
        shifted = np.zeros((H, W), dtype=np.float32)
        shifted[dy:, dx:] = m[:-dy, :-dx].astype(np.float32) * s
        sh = np.maximum(sh, shifted)
    sh_img = Image.fromarray((sh * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=2.5))
    return np.array(sh_img, dtype=np.float32) / 255.0

shadow_map = build_shadow()

# Warm, balanced, cozy palettes (NO bleached-white floors!)
THEMES = {
    'day': {
        'bg_out': (222, 226, 214),       # Warm sage-stone outer canvas
        'bg_in': (216, 219, 204),        # Cozy warm parchment-stone campus ground (NOT white!)
        'campus_edge': (190, 198, 180),
        'plaza': (224, 221, 208),        # Warm courtyard sandstone
        'road': (236, 234, 223),         # Crisp warm cream-limestone roads
        'road_edge': (198, 194, 180),
        'path': (232, 229, 217),
        'redbrick': (214, 166, 148),     # Terracotta brick walkway
        'lawn_light': (182, 208, 150),   # Plant-derived natural soft lawn
        'lawn_deep': (158, 190, 128),    # Deeper lawn under dense woodland
        'shrub': (128, 172, 102),        # Rounded shrub beds
        'track': (198, 124, 100),
        'field': (134, 184, 112),
        'court_blue': (92, 156, 180),
        'court_green': (100, 168, 138),
        'court_pink': (214, 148, 142),
        'court_red': (194, 116, 106),
        'court_line': (246, 248, 244),
        'stage': (214, 206, 190),
        'water_shallow': (146, 204, 198),
        'water_mid': (108, 176, 180),
        'water_deep': (88, 156, 168),
        'water_edge': (72, 128, 134),
        'water_ripple': (172, 222, 216),
        'lotus': (104, 166, 110),
        'lotus_bloom': (244, 174, 186),
        'bridge': (238, 230, 214),
        'bridge_edge': (140, 126, 104),
        'shadow': (38, 56, 46),
        'bld': {
            1: (230, 222, 206),
            2: (202, 124, 94),
            3: (110, 162, 136),
            4: (128, 166, 196),
            5: (198, 206, 210),
            6: (234, 226, 210),
            7: (216, 208, 192),
        },
        'bld_edge': (114, 106, 92),
        'trees': [(116, 168, 96), (98, 154, 84), (132, 178, 106)],
        'tree_rim': (74, 122, 64),
        'palm': (76, 144, 78),
        'palm_hi': (116, 180, 106),
        'flower': (224, 126, 114),
        'line_pitch': (248, 250, 244, 215),
        'line_track': (248, 240, 232, 135),
    },
    'dusk': {
        'bg_out': (34, 33, 32),
        'bg_in': (48, 46, 42),
        'campus_edge': (66, 62, 56),
        'plaza': (58, 55, 50),
        'road': (76, 71, 64),
        'road_edge': (56, 52, 47),
        'path': (68, 63, 57),
        'redbrick': (106, 70, 58),
        'lawn_light': (54, 68, 52),
        'lawn_deep': (44, 58, 44),
        'shrub': (52, 78, 48),
        'track': (136, 76, 60),
        'field': (56, 84, 54),
        'court_blue': (48, 84, 104),
        'court_green': (46, 90, 78),
        'court_pink': (124, 80, 78),
        'court_red': (124, 68, 62),
        'court_line': (200, 194, 184),
        'stage': (90, 82, 72),
        'water_shallow': (56, 92, 100),
        'water_mid': (42, 74, 86),
        'water_deep': (32, 58, 74),
        'water_edge': (86, 122, 130),
        'water_ripple': (76, 114, 122),
        'lotus': (50, 88, 60),
        'lotus_bloom': (206, 132, 142),
        'bridge': (124, 110, 94),
        'bridge_edge': (172, 150, 122),
        'shadow': (14, 12, 10),
        'bld': {
            1: (126, 110, 92),
            2: (160, 96, 68),
            3: (84, 122, 106),
            4: (84, 116, 140),
            5: (112, 118, 122),
            6: (144, 126, 106),
            7: (120, 108, 94),
        },
        'bld_edge': (34, 28, 22),
        'trees': [(60, 94, 56), (50, 82, 48), (70, 104, 62)],
        'tree_rim': (38, 64, 36),
        'palm': (50, 88, 56),
        'palm_hi': (78, 120, 76),
        'flower': (178, 92, 82),
        'line_pitch': (204, 198, 188, 175),
        'line_track': (202, 180, 164, 105),
    },
    'winter': {
        'bg_out': (210, 223, 234),
        'bg_in': (218, 230, 239),
        'campus_edge': (184, 202, 218),
        'plaza': (226, 235, 242),
        'road': (239, 244, 249),
        'road_edge': (190, 206, 220),
        'path': (233, 240, 246),
        'redbrick': (202, 178, 180),
        'lawn_light': (194, 215, 222),
        'lawn_deep': (172, 198, 206),
        'shrub': (142, 178, 184),
        'track': (186, 144, 142),
        'field': (186, 212, 216),
        'court_blue': (124, 170, 196),
        'court_green': (138, 182, 188),
        'court_pink': (206, 174, 180),
        'court_red': (190, 146, 148),
        'court_line': (248, 252, 255),
        'stage': (218, 226, 234),
        'water_shallow': (156, 202, 224),
        'water_mid': (118, 174, 204),
        'water_deep': (94, 150, 186),
        'water_edge': (76, 124, 152),
        'water_ripple': (186, 224, 240),
        'lotus': (126, 164, 172),
        'lotus_bloom': (222, 210, 226),
        'bridge': (240, 246, 251),
        'bridge_edge': (122, 144, 164),
        'shadow': (46, 70, 96),
        'bld': {
            1: (238, 244, 250),
            2: (216, 174, 166),
            3: (154, 188, 198),
            4: (148, 182, 208),
            5: (220, 230, 240),
            6: (242, 248, 252),
            7: (228, 236, 244),
        },
        'bld_edge': (108, 130, 152),
        'trees': [(128, 170, 176), (112, 156, 164), (144, 182, 188)],
        'tree_rim': (88, 132, 140),
        'palm': (104, 152, 160),
        'palm_hi': (146, 190, 196),
        'flower': (202, 154, 160),
        'line_pitch': (248, 252, 255, 200),
        'line_track': (246, 250, 255, 140),
    }
}

def draw_roads_pil(img_np, pal):
    pil = Image.fromarray(np.clip(img_np, 0, 255).astype(np.uint8), mode='RGB')
    draw = ImageDraw.Draw(pil)

    def poly_pts(pts):
        return [((x - X0) * PPM, (z - Z0) * PPM) for x, z in pts]

    for kind, fill_key, edge_key in [('path', 'path', 'road_edge'), ('road', 'road', 'road_edge')]:
        for r in meta.get('roads') or []:
            if r.get('kind') != kind:
                continue
            pts = poly_pts(r['points'])
            w = max(5, int((r.get('width') or 4) * PPM))
            draw.line(pts, fill=pal[edge_key], width=w + 3, joint='curve')
            draw.line(pts, fill=pal[fill_key], width=w, joint='curve')

    return np.array(pil, dtype=np.float32)

def render_theme(name, pal):
    # 0. Warm balanced ground base (NOT white!)
    img = np.zeros((H, W, 3), dtype=np.float32)
    img[:, :] = pal['bg_out']
    img[campus_smooth] = pal['bg_in']

    cs_er = np.array(Image.fromarray(campus_smooth.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(5))) > 127
    img[campus_smooth & (~cs_er)] = pal['campus_edge']

    # Courtyard paving
    img[(ground_id == 1) & campus_soft] = pal['plaza']

    # 1. ORGANIC PLANT-DERIVED GREEN LAWNS (soft rounded halos directly from real plants!)
    lawn_t = np.clip((plant_blur_hi - 0.14) / 0.22, 0.0, 1.0) * campus_soft.astype(np.float32)
    grove_t = np.clip((grove_blur_hi - 0.24) / 0.28, 0.0, 1.0) * campus_soft.astype(np.float32)
    c_ll = np.array(pal['lawn_light'], dtype=np.float32)
    c_ld = np.array(pal['lawn_deep'], dtype=np.float32)
    img = img * (1.0 - lawn_t[:, :, None]) + c_ll * lawn_t[:, :, None]
    img = img * (1.0 - grove_t[:, :, None] * 0.72) + c_ld * (grove_t[:, :, None] * 0.72)

    # 2. Crisp continuous campus road network ON TOP of lawns so roads stay 100% clean & navigable!
    img = draw_roads_pil(img, pal)

    # Real campus roads & redbrick corridors (preserve plant-derived lawn where road isn't explicit)
    # Wait: keep only non-lawn road pixels or crisp redbrick
    road_m = (ground_id == 2) & campus_soft & (plant_blur_hi < 0.34)
    img[road_m] = pal['road']
    img[(ground_id == 3) & campus_soft] = pal['redbrick']

    # Rounded shrub & hedge strips (right where real shrubs/hedges grow!)
    shrub_m = (shrub_blur_hi > 0.32) & campus_soft & (~bld_clean) & (~water_clean) & (ground_id < 4)
    if shrub_m.any():
        st = np.clip((shrub_blur_hi[shrub_m] - 0.32) / 0.25, 0.0, 1.0)[:, None]
        img[shrub_m] = img[shrub_m] * (1.0 - st * 0.82) + np.array(pal['shrub'], dtype=np.float32) * (st * 0.82)

    # 3. Sports complex & ALL courts
    img[ground_id == 4] = pal['track']
    img[ground_id == 5] = pal['field']
    field_m = ground_id == 5
    if field_m.any():
        xs = np.arange(W)[None, :]
        stripe = ((xs // (6 * PPM)) % 2 == 0)
        img[field_m & stripe] = np.clip(img[field_m & stripe] * 1.045, 0, 255)

    for gid, key in [(6, 'court_blue'), (7, 'court_green'), (8, 'court_pink'), (9, 'court_red'), (10, 'stage'), (11, 'stage')]:
        m = ground_id == gid
        if m.any():
            img[m] = pal[key]

    court_m = (ground_id == 6) | (ground_id == 7) | (ground_id == 8) | (ground_id == 9)
    if court_m.any():
        cm_in = np.array(Image.fromarray(court_m.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(5))) > 127
        c_edge = court_m & (~cm_in)
        img[c_edge] = img[c_edge] * 0.35 + np.array(pal['court_line'], dtype=np.float32) * 0.65

    # 4. Dongpo Lake + Southern Waterway
    wm = water_clean
    if wm.any():
        d = water_depth[wm]
        t1 = np.clip(d / 6.0, 0.0, 1.0)[:, None]
        t2 = np.clip((d - 6.0) / 14.0, 0.0, 1.0)[:, None]
        c_sh = np.array(pal['water_shallow'], dtype=np.float32)
        c_md = np.array(pal['water_mid'], dtype=np.float32)
        c_dp = np.array(pal['water_deep'], dtype=np.float32)
        wcol = c_sh * (1 - t1) + c_md * t1
        wcol = wcol * (1 - t2) + c_dp * t2
        img[wm] = wcol

        edge_w = wm & (water_depth <= 1.6)
        ripple_w = wm & (water_depth >= 6.0) & (water_depth <= 7.0)
        img[edge_w] = img[edge_w] * 0.42 + np.array(pal['water_edge'], dtype=np.float32) * 0.58
        img[ripple_w] = img[ripple_w] * 0.68 + np.array(pal['water_ripple'], dtype=np.float32) * 0.32

    lm = (lotus_mask > 0) & wm
    if lm.any():
        img[lm] = img[lm] * 0.35 + np.array(pal['lotus'], dtype=np.float32) * 0.65

    # 5. Bridges over water
    bm = bridge_clean
    if bm.any():
        bsh = np.zeros((H, W), dtype=bool)
        bsh[4:, 4:] = bm[:-4, :-4]
        bsh &= wm & (~bm)
        img[bsh] = img[bsh] * 0.72 + np.array(pal['shadow'], dtype=np.float32) * 0.28
        img[bm] = pal['bridge']
        bm_er = np.array(Image.fromarray(bm.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(3))) > 127
        img[bm & (~bm_er)] = pal['bridge_edge']

    # Track & football pitch markings
    pil = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), mode='RGB').convert('RGBA')
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov)

    tr = meta.get('track')
    if tr:
        tx = (tr['position'][0] - X0) * PPM
        tz = (tr['position'][1] - Z0) * PPM
        tlen = tr['length'] * PPM
        twid = tr['width'] * PPM
        for inset in (2.2, 5.2, 8.2):
            ins = inset * PPM
            rx0, ry0 = tx - tlen / 2 + ins, tz - twid / 2 + ins
            rx1, ry1 = tx + tlen / 2 - ins, tz + twid / 2 - ins
            draw.rounded_rectangle([rx0, ry0, rx1, ry1], radius=(ry1 - ry0) / 2, outline=pal['line_track'], width=2)
        fw = (tr['straight'] - 4) * PPM
        fh = (tr['width'] - 25) * PPM
        fx0, fy0 = tx - fw / 2, tz - fh / 2
        fx1, fy1 = tx + fw / 2, tz + fh / 2
        lp = pal['line_pitch']
        draw.rectangle([fx0, fy0, fx1, fy1], outline=lp, width=2)
        draw.line([(tx, fy0), (tx, fy1)], fill=lp, width=2)
        cr = 9.15 * PPM
        draw.ellipse([tx - cr, tz - cr, tx + cr, tz + cr], outline=lp, width=2)
        pbw, pbh = 16.5 * PPM, 34 * PPM
        draw.rectangle([fx0, tz - pbh / 2, fx0 + pbw, tz + pbh / 2], outline=lp, width=2)
        draw.rectangle([fx1 - pbw, tz - pbh / 2, fx1, tz + pbh / 2], outline=lp, width=2)

    pil = Image.alpha_composite(pil, ov).convert('RGB')
    img = np.array(pil, dtype=np.float32)

    # 6. Soft 2.5D architectural drop shadows
    sh_a = shadow_map * (~bld_clean).astype(np.float32)
    sh_col = np.array(pal['shadow'], dtype=np.float32)
    img = img * (1.0 - sh_a[:, :, None]) + sh_col * sh_a[:, :, None]

    # 7. Clean flat-shaded campus buildings + crisp outer architectural ink outline
    for bid, col in pal['bld'].items():
        m = bld_id_clean == bid
        if m.any():
            img[m] = col
    img[bld_outline] = img[bld_outline] * 0.30 + np.array(pal['bld_edge'], dtype=np.float32) * 0.70

    # 8. Lush, tidy illustrated trees, palms, flower accents, lotus blossoms & winter spruce!
    pil = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), mode='RGB').convert('RGBA')
    ov2 = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(ov2)

    if lm.any():
        ys, xs = np.where(lm)
        rng = np.random.default_rng(42)
        if len(xs) > 0:
            picks = rng.choice(len(xs), size=min(24, len(xs)), replace=False)
            bc = (*pal['lotus_bloom'], 220)
            for idx in picks:
                cx, cy = int(xs[idx]), int(ys[idx])
                d2.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=bc)

    # Tiny warm flowerbed accents
    fl_col = (*pal['flower'], 195)
    for fx, fz, fr, _ in flowers_sampled:
        cx, cy = fx * PPM, fz * PPM
        r = max(3.0, fr * PPM * 0.55)
        d2.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fl_col)

    # Lush illustrated broadleaf trees (3 harmonious tones + soft drop shadow + sunlit crescent!)
    t_sh = (*pal['shadow'], 42)
    t_rim = (*pal['tree_rim'], 180)
    for tx_g, tz_g, tr_m, tone in trees_sampled:
        cx, cy = tx_g * PPM, tz_g * PPM
        r = max(6.0, min(14.5, tr_m * PPM * 0.68))
        tc = pal['trees'][tone % len(pal['trees'])]
        t_fill = (*tc, 200)
        t_hi = (min(255, tc[0] + 22), min(255, tc[1] + 22), min(255, tc[2] + 16), 140)
        d2.ellipse([cx - r + 3, cy - r + 4, cx + r + 3, cy + r + 4], fill=t_sh)
        d2.ellipse([cx - r, cy - r, cx + r, cy + r], fill=t_fill, outline=t_rim, width=1)
        d2.ellipse([cx - r * 0.62, cy - r * 0.62, cx + r * 0.25, cy + r * 0.25], fill=t_hi)

    # Iconic royal palm crowns (East-Gate palm boulevard & Dongpo Lake!)
    p_fill = (*pal['palm'], 215)
    p_hi = (*pal['palm_hi'], 225)
    for px_g, pz_g, pr_m, _ in palms_sampled:
        cx, cy = px_g * PPM, pz_g * PPM
        r = max(5.5, min(10.5, pr_m * PPM * 0.72))
        d2.ellipse([cx - r + 2, cy - r + 3, cx + r + 2, cy + r + 3], fill=t_sh)
        d2.ellipse([cx - r, cy - r, cx + r, cy + r], fill=p_fill, outline=p_hi, width=1)
        # Subtle 4-frond starburst highlight inside palm crown so palms read distinct from broadleaves!
        fr = r * 0.65
        d2.line([(cx - fr, cy), (cx + fr, cy)], fill=p_hi, width=1)
        d2.line([(cx, cy - fr), (cx, cy + fr)], fill=p_hi, width=1)

    if name == 'winter':
        tx, tz = (3.5 - X0) * PPM, (-84.0 - Z0) * PPM
        d2.ellipse([tx - 18, tz - 18, tx + 18, tz + 18], fill=(66, 128, 108, 220), outline=(238, 248, 255, 230), width=2)
        d2.ellipse([tx - 5, tz - 5, tx + 5, tz + 5], fill=(255, 226, 130, 245))

    pil = Image.alpha_composite(pil, ov2).convert('RGB')

    out_w, out_h = 1485, 1410
    final_im = pil.resize((out_w, out_h), Image.Resampling.LANCZOS)
    webp_path = os.path.join(OUT_ASSETS, f'campus-map-{name}.webp')
    final_im.save(webp_path, 'WEBP', quality=90, method=6)
    size_kb = os.path.getsize(webp_path) / 1024
    print(f'Saved {webp_path} ({out_w}x{out_h}, {size_kb:.1f} KB)')

for theme_name, palette in THEMES.items():
    render_theme(theme_name, palette)
