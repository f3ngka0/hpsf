# tools/scene/make_flora_textures.py
# 生成高精度超采样写实植物透明镂空枝叶簇贴图 + 法线贴图（阔叶乔木、垂柳、灌木、放射叶脉荷叶）
import math
import os
import random
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), "assets", "flora")
os.makedirs(OUT, exist_ok=True)


def clamp(v, lo=0, hi=255):
    return int(max(lo, min(hi, round(v))))


def draw_leaf(draw_col, draw_nrm, cx, cy, length, width, angle, base_rgb, tip_rgb, vein_rgb, curve=0.07):
    """在 2x 超采样画布上画一片写实自然叶片（柔和叶脉、叶面明暗折痕、微阴影轮廓）与法线。"""
    ca, sa = math.cos(angle), math.sin(angle)
    px_dir, py_dir = -sa, ca

    def pt(t, s):
        profile = math.sin(math.pi * (t ** 0.76)) * (1.0 - 0.14 * (t ** 2))
        bend = curve * length * (t * t)
        lx = t * length
        ly = s * width * 0.5 * profile + bend
        return (cx + lx * ca + ly * px_dir, cy + lx * sa + ly * py_dir)

    steps = 12
    poly = [pt(i / steps, 1.0) for i in range(steps + 1)] + [pt(i / steps, -1.0) for i in range(steps - 1, 0, -1)]
    r0, g0, b0 = base_rgb
    r1, g1, b1 = tip_rgb
    mid_col = (clamp((r0 + r1) * 0.5), clamp((g0 + g1) * 0.5), clamp((b0 + b1) * 0.5), 255)
    edge_col = (clamp(r0 * 0.80), clamp(g0 * 0.82), clamp(b0 * 0.78), 255)
    draw_col.polygon(poly, fill=mid_col, outline=edge_col)

    # 左受光面 / 右背光面自然折面渐变（alpha 必须为 255，保证叶片实心不发白）
    half_lit = [pt(i / steps, 0.0) for i in range(steps + 1)] + [pt(i / steps, 1.0) for i in range(steps - 1, -1, -1)]
    half_shd = [pt(i / steps, 0.0) for i in range(steps + 1)] + [pt(i / steps, -1.0) for i in range(steps - 1, -1, -1)]
    draw_col.polygon(half_lit, fill=(clamp(r1 * 1.02), clamp(g1 * 1.02), clamp(b1 * 0.96), 255))
    draw_col.polygon(half_shd, fill=(clamp(r0 * 0.88), clamp(g0 * 0.90), clamp(b0 * 0.86), 255))

    # 法线：左右半叶微折，阳光照射有自然立体感
    nx_l = clamp(128 + px_dir * 38)
    ny_l = clamp(128 - py_dir * 38)
    nx_r = clamp(128 - px_dir * 38)
    ny_r = clamp(128 + py_dir * 38)
    draw_nrm.polygon(half_lit, fill=(nx_l, ny_l, 235, 255))
    draw_nrm.polygon(half_shd, fill=(nx_r, ny_r, 235, 255))

    # 极柔和中脉与侧脉（不透明混合为浅一档自然绿，不发白）
    v_col = (clamp((r1 + vein_rgb[0]) * 0.5), clamp((g1 + vein_rgb[1]) * 0.5), clamp((b1 + vein_rgb[2]) * 0.5), 255)
    spine = [pt(i / 8.0, 0.0) for i in range(9)]
    draw_col.line(spine, fill=v_col, width=max(1, int(width * 0.05)))
    for k in range(2, 7):
        tk = k / 8.0
        p0 = pt(tk, 0.0)
        p1 = pt(min(0.92, tk + 0.14), 0.72)
        p2 = pt(min(0.92, tk + 0.14), -0.72)
        draw_col.line([p0, p1], fill=v_col, width=1)
        draw_col.line([p0, p2], fill=v_col, width=1)


def make_broadleaf_cluster(filename_base, seed, leaf_count=135, leaf_len_range=(78, 138), leaf_w_ratio=0.46, palette=None, droop=False):
    """2x 超采样 (1024->512) 生成写实自然、饱满且带自然透光孔隙的枝叶簇贴图 + 法线图。"""
    rng = random.Random(seed)
    S = 1024
    col = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    nrm = Image.new("RGBA", (S, S), (128, 128, 255, 0))
    dc = ImageDraw.Draw(col, "RGBA")
    dn = ImageDraw.Draw(nrm, "RGBA")

    if palette is None:
        # 晴天自然亚热带深中亮三阶绿（合浦榕树/樟树/芒果树）
        palette = [
            ((42, 78, 34), (58, 98, 44), (82, 118, 58)),
            ((54, 96, 40), (76, 124, 52), (102, 146, 68)),
            ((68, 116, 46), (96, 148, 62), (124, 168, 80)),
            ((82, 132, 52), (114, 164, 70), (140, 184, 88)),
        ]

    cx, cy = S * 0.5, S * (0.14 if droop else 0.50)
    twigs = []
    twig_n = 11 if not droop else 9
    for i in range(twig_n):
        if droop:
            ang = math.pi * 0.5 + (i - (twig_n - 1) * 0.5) * 0.16 + rng.uniform(-0.06, 0.06)
            tlen = rng.uniform(S * 0.55, S * 0.78)
        else:
            ang = (i / twig_n) * math.pi * 2.0 + rng.uniform(-0.24, 0.24)
            tlen = rng.uniform(S * 0.24, S * 0.42)
        ex = cx + math.cos(ang) * tlen
        ey = cy + math.sin(ang) * tlen
        mx = (cx + ex) * 0.5 + rng.uniform(-34, 34)
        my = (cy + ey) * 0.5 + rng.uniform(-34, 34)
        twigs.append((cx, cy, mx, my, ex, ey, ang))
        dc.line([(cx, cy), (mx, my), (ex, ey)], fill=(76, 62, 44, 240), width=5)
        dn.line([(cx, cy), (mx, my), (ex, ey)], fill=(128, 128, 240, 255), width=5)

    # 分四层叠画：底层深暗内叶（遮住中心枝叉、形成真实内部阴影） -> 中暗 -> 中亮 -> 顶层受光嫩叶
    layers = [
        (int(leaf_count * 0.26), [0], 1.05, 0.05, 0.72),
        (int(leaf_count * 0.28), [0, 1], 1.00, 0.12, 0.92),
        (int(leaf_count * 0.26), [1, 2], 0.94, 0.18, 0.98),
        (leaf_count - int(leaf_count * 0.80), [2, 3], 0.86, 0.20, 0.98),
    ]
    for cnt, pal_idxs, scale_mul, t_min, t_max in layers:
        for _ in range(cnt):
            tw = rng.choice(twigs)
            t = rng.uniform(t_min, t_max)
            omt = 1.0 - t
            bx = omt * omt * tw[0] + 2 * omt * t * tw[2] + t * t * tw[4] + rng.uniform(-24, 24)
            by = omt * omt * tw[1] + 2 * omt * t * tw[3] + t * t * tw[5] + rng.uniform(-24, 24)
            side = rng.choice([-1, 1])
            if droop:
                ang = tw[6] + side * rng.uniform(0.18, 0.82)
            else:
                ang = tw[6] + side * rng.uniform(0.15, 1.45) + rng.uniform(-0.35, 0.35)
            llen = rng.uniform(leaf_len_range[0], leaf_len_range[1]) * scale_mul
            lw = llen * leaf_w_ratio * rng.uniform(0.84, 1.16)
            # 柔和收缩靠近四边的叶片，绝不裁切平边
            margin = 22
            tip_x = bx + math.cos(ang) * llen
            tip_y = by + math.sin(ang) * llen
            if tip_x < margin or tip_x > S - margin or tip_y < margin or tip_y > S - margin:
                llen *= 0.62
                lw *= 0.68
            base_c, tip_c, vein_c = palette[rng.choice(pal_idxs)]
            jit = rng.uniform(0.90, 1.12)
            base_c = tuple(clamp(c * jit) for c in base_c)
            tip_c = tuple(clamp(c * jit) for c in tip_c)
            draw_leaf(dc, dn, bx, by, llen, lw, ang, base_c, tip_c, vein_c, curve=rng.uniform(-0.10, 0.10))

    # 2x -> 1x 高质量抗锯齿降采样 (512x512)
    col_out = col.resize((512, 512), Image.Resampling.LANCZOS)
    nrm_out = nrm.resize((512, 512), Image.Resampling.LANCZOS)

    # 透明像素 RGB 扩色为同色系自然绿（防止 mipmap 边界发黑！）
    cpx = col_out.load()
    npx = nrm_out.load()
    for y in range(512):
        for x in range(512):
            r, g, b, a = cpx[x, y]
            if a < 14:
                cpx[x, y] = (62, 102, 46, 0)
                npx[x, y] = (128, 128, 255, 255)
            else:
                nr, ng, nb, _ = npx[x, y]
                npx[x, y] = (nr, ng, nb, 255)

    col_out.save(os.path.join(OUT, f"{filename_base}.png"), optimize=True)
    nrm_out.convert("RGB").save(os.path.join(OUT, f"{filename_base}_normal.png"), optimize=True)
    print(f"[flora-tex] wrote {filename_base}.png + _normal.png")


def make_lotus_leaf():
    """生成 512x512 极写实荷叶贴图（细腻绒面、20条分叉放射主脉、浅黄脐心、波浪荷边与天然缺口）+ 法线图。"""
    S = 512
    cx, cy = S * 0.5, S * 0.5
    R_base = S * 0.45
    col = Image.new("RGBA", (S, S), (62, 108, 52, 0))
    nrm = Image.new("RGB", (S, S), (128, 128, 255))
    cpx = col.load()
    npx = nrm.load()

    vein_angles = [(i / 20.0) * math.pi * 2.0 + 0.05 * math.sin(i * 2.7) for i in range(20)]

    def h2(ix, iy):
        n = math.sin(ix * 127.1 + iy * 311.7) * 43758.5453
        return n - math.floor(n)

    def vnoise(x, y):
        ix, iy = math.floor(x), math.floor(y)
        fx, fy = x - ix, y - iy
        ux, uy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        a, b = h2(ix, iy), h2(ix + 1, iy)
        c, d = h2(ix, iy + 1), h2(ix + 1, iy + 1)
        return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy

    for y in range(S):
        dy = y - cy
        for x in range(S):
            dx = x - cx
            dist = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            wave = (
                1.0
                + 0.044 * math.sin(ang * 7.0 + 0.4)
                + 0.026 * math.cos(ang * 13.0 - 0.8)
                + 0.014 * math.sin(ang * 21.0 + 1.5)
            )
            notch_d = abs(((ang - 0.35 + math.pi) % (2 * math.pi)) - math.pi)
            notch = 0.095 * math.exp(-((notch_d / 0.14) ** 2))
            R = R_base * (wave - notch)
            rn = dist / max(1.0, R)
            if rn > 1.0:
                continue

            min_v = 1e9
            for va in vein_angles:
                da = abs(((ang - va + math.pi) % (2 * math.pi)) - math.pi)
                if rn < 0.72:
                    d_arc = da * rn
                else:
                    fork = (rn - 0.72) * 0.42
                    d_arc = min(abs(da - fork) * rn, abs(da + fork) * rn)
                if d_arc < min_v:
                    min_v = d_arc

            vein_w = 0.013 * (1.0 - 0.48 * rn) + 0.0028
            vein_t = max(0.0, 1.0 - min_v / vein_w)
            vein_t = vein_t * vein_t * (3.0 - 2.0 * vein_t)

            navel = math.exp(-((rn / 0.072) ** 2))
            sector_ripple = math.sin(ang * 20.0) * 0.5 + 0.5
            # 柔和有机的荷叶表面绒质微变化（无棋盘格）
            velvet = (vnoise(x * 0.045, y * 0.045) * 0.65 + vnoise(x * 0.14, y * 0.14) * 0.35 - 0.5) * 20.0

            base_r = 74 + (1.0 - rn) * 18 + sector_ripple * 7 + velvet * 0.7
            base_g = 126 + (1.0 - rn) * 22 + sector_ripple * 9 + velvet
            base_b = 60 + (1.0 - rn) * 10 + sector_ripple * 5 + velvet * 0.55

            if rn > 0.85:
                ef = (rn - 0.85) / 0.15
                base_r -= ef * 14
                base_g -= ef * 20
                base_b -= ef * 10

            r = base_r * (1.0 - vein_t * 0.52) + 158 * (vein_t * 0.52)
            g = base_g * (1.0 - vein_t * 0.52) + 194 * (vein_t * 0.52)
            b = base_b * (1.0 - vein_t * 0.52) + 106 * (vein_t * 0.52)

            r = r * (1.0 - navel * 0.70) + 186 * (navel * 0.70)
            g = g * (1.0 - navel * 0.70) + 206 * (navel * 0.70)
            b = b * (1.0 - navel * 0.70) + 124 * (navel * 0.70)

            alpha = 255 if rn < 0.97 else clamp((1.0 - rn) / 0.03 * 255)
            cpx[x, y] = (clamp(r), clamp(g), clamp(b), alpha)

            ux = dx / max(1.0, dist)
            uy = dy / max(1.0, dist)
            tx_v, ty_v = -uy, ux
            fold = math.cos(ang * 20.0) * 18.0 * rn
            cup = rn * 22.0
            nx = clamp(128 + tx_v * fold - ux * cup)
            ny = clamp(128 - ty_v * fold + uy * cup)
            nz = clamp(238 - vein_t * 16)
            npx[x, y] = (nx, ny, nz)

    col.save(os.path.join(OUT, "lotus_leaf.png"), optimize=True)
    nrm.save(os.path.join(OUT, "lotus_leaf_normal.png"), optimize=True)
    print("[flora-tex] wrote lotus_leaf.png + lotus_leaf_normal.png")


if __name__ == "__main__":
    make_broadleaf_cluster("leaf_broadleaf", seed=202611, leaf_count=145, leaf_len_range=(82, 138), leaf_w_ratio=0.47)
    make_broadleaf_cluster(
        "leaf_willow",
        seed=202612,
        leaf_count=165,
        leaf_len_range=(86, 152),
        leaf_w_ratio=0.22,
        droop=True,
        palette=[
            ((54, 96, 38), (78, 124, 48), (104, 148, 64)),
            ((68, 114, 44), (96, 146, 58), (124, 168, 76)),
            ((80, 128, 50), (112, 162, 66), (138, 182, 84)),
            ((94, 142, 54), (128, 176, 74), (154, 196, 92)),
        ],
    )
    make_broadleaf_cluster(
        "leaf_shrub",
        seed=202613,
        leaf_count=175,
        leaf_len_range=(68, 118),
        leaf_w_ratio=0.52,
        palette=[
            ((48, 88, 34), (70, 116, 44), (96, 142, 62)),
            ((60, 108, 40), (88, 140, 54), (118, 164, 74)),
            ((74, 124, 46), (106, 156, 62), (134, 180, 82)),
            ((88, 138, 50), (124, 172, 70), (152, 194, 90)),
        ],
    )
    make_lotus_leaf()
