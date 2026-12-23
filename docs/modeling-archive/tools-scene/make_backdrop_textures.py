# tools/scene/make_backdrop_textures.py
# Generates 3 compact, tileable Guangxi county-town (合浦县城) building facade textures
# for the surrounding urban backdrop (designed to be tinted cleanly via vertex COLOR_0).
import os
import random
from PIL import Image, ImageDraw

OUT_DIR = os.path.join(os.path.dirname(__file__), "assets", "backdrop")
os.makedirs(OUT_DIR, exist_ok=True)


def add_subtle_grit(img: Image.Image, strength=6, seed=1):
    rng = random.Random(seed)
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            d = rng.randint(-strength, strength)
            px[x, y] = (
                max(0, min(255, r + d)),
                max(0, min(255, g + d)),
                max(0, min(255, b + d)),
            )


def make_res_facade():
    # 256x256 tile = 4 window bays wide x 4 floors tall (neutral light base so vertex colors tint cleanly!)
    W, H = 256, 256
    img = Image.new("RGB", (W, H), (228, 226, 220))
    draw = ImageDraw.Draw(img)
    rng = random.Random(101)

    # Subtle vertical & horizontal ceramic tile joints (classic Guangxi county exterior)
    for y in range(0, H, 8):
        draw.line([(0, y), (W, y)], fill=(214, 212, 206), width=1)
    for x in range(0, W, 16):
        draw.line([(x, 0), (x, H)], fill=(218, 216, 210), width=1)

    floors = 4
    bays = 4
    fh = H // floors
    bw = W // bays

    for fl in range(floors):
        y0 = fl * fh
        # Floor slab horizontal band & subtle eave shadow
        draw.rectangle([0, y0, W, y0 + 5], fill=(205, 204, 198))
        draw.rectangle([0, y0 + 5, W, y0 + 7], fill=(184, 184, 180))

        for b in range(bays):
            x0 = b * bw
            # Recessed window/balcony opening
            wx0, wy0 = x0 + 11, y0 + 14
            wx1, wy1 = x0 + bw - 11, y0 + fh - 11
            # Outer window frame & top shadow
            draw.rectangle([wx0 - 2, wy0 - 2, wx1 + 2, wy1 + 2], fill=(188, 188, 184))
            # Soft daylight county glass (subtle atmospheric depth so campus remains the crisp star)
            v = rng.randint(-8, 10)
            glass = (106 + v, 122 + v, 132 + v)
            draw.rectangle([wx0, wy0, wx1, wy1], fill=glass)
            draw.rectangle([wx0 + 1, wy0 + 1, wx1 - 1, wy0 + (wy1 - wy0) // 2], fill=(128 + v, 144 + v, 154 + v))
            # Aluminum mullions (center vertical + transom bar)
            mx = (wx0 + wx1) // 2
            my = wy0 + int((wy1 - wy0) * 0.34)
            draw.line([(mx, wy0), (mx, wy1)], fill=(192, 196, 198), width=2)
            draw.line([(wx0, my), (wx1, my)], fill=(192, 196, 198), width=2)
            # Window sill
            draw.rectangle([wx0 - 3, wy1 + 1, wx1 + 3, wy1 + 4], fill=(238, 236, 230))
            # Occasional small AC outdoor unit under window
            if rng.random() < 0.45:
                ax = wx1 - 14
                ay = wy1 + 4
                draw.rectangle([ax, ay, ax + 11, ay + 7], fill=(224, 224, 220), outline=(165, 165, 162))
                draw.ellipse([ax + 2, ay + 1, ax + 7, ay + 6], fill=(125, 128, 130))

    add_subtle_grit(img, strength=5, seed=11)
    img.save(os.path.join(OUT_DIR, "county_facade_res.png"))


def make_shop_facade():
    # 256x128 tile = 4 ground-floor county shophouse bays (for 1F along main streets)
    W, H = 256, 128
    img = Image.new("RGB", (W, H), (218, 214, 206))
    draw = ImageDraw.Draw(img)
    rng = random.Random(202)
    bays = 4
    bw = W // bays

    # Upper signboard fascia band
    draw.rectangle([0, 0, W, 32], fill=(202, 199, 192))
    draw.rectangle([0, 32, W, 36], fill=(160, 158, 154))

    sign_pal = [
        (168, 72, 62),   # muted red-terracotta shop sign
        (68, 114, 154),  # muted county blue sign
        (66, 124, 92),   # pharmacy/convenience green
        (184, 146, 78),  # warm ochre sign
    ]

    for b in range(bays):
        x0 = b * bw
        # Muted shop signboard above storefront
        sc = sign_pal[b % len(sign_pal)]
        draw.rectangle([x0 + 4, 5, x0 + bw - 4, 29], fill=sc, outline=(228, 226, 220))
        # Abstract muted lettering strokes (not distracting gibberish, looks real from distance)
        for k in range(4):
            lx = x0 + 13 + k * 10
            draw.rectangle([lx, 12, lx + 6, 22], fill=(238, 236, 228))

        # Concrete pillar sides
        draw.rectangle([x0, 36, x0 + 6, H], fill=(210, 207, 200))
        draw.rectangle([x0 + bw - 6, 36, x0 + bw, H], fill=(210, 207, 200))

        # Storefront interior / roll-up shutter
        sx0, sx1 = x0 + 6, x0 + bw - 6
        if b % 2 == 0:
            # Open glass storefront with dark warm interior
            draw.rectangle([sx0, 38, sx1, H - 4], fill=(62, 66, 70))
            draw.rectangle([sx0 + 3, 44, sx1 - 3, H - 10], fill=(82, 88, 92))
            draw.line([((sx0 + sx1) // 2, 38), ((sx0 + sx1) // 2, H - 4)], fill=(175, 178, 180), width=2)
        else:
            # Classic Guangxi ribbed metal roll-up shutter
            draw.rectangle([sx0, 38, sx1, H - 4], fill=(154, 160, 164))
            for sy in range(42, H - 4, 5):
                draw.line([(sx0, sy), (sx1, sy)], fill=(124, 130, 134), width=1)
        # Sidewalk curb base
        draw.rectangle([x0, H - 6, x0 + bw, H], fill=(172, 170, 164))

    add_subtle_grit(img, strength=5, seed=22)
    img.save(os.path.join(OUT_DIR, "county_facade_shop.png"))


def make_tower_facade():
    # 256x256 tile = 4 wide apartment bays x 6 floors tall (modern county high-rises / mid-rise slabs)
    W, H = 256, 256
    img = Image.new("RGB", (W, H), (226, 224, 218))
    draw = ImageDraw.Draw(img)
    rng = random.Random(303)

    floors = 6
    bays = 4
    fh = H / floors
    bw = W // bays

    for fl in range(floors):
        y0 = int(fl * fh)
        y1 = int((fl + 1) * fh)
        # Horizontal floor cornice band
        draw.rectangle([0, y0, W, y0 + 4], fill=(200, 198, 192))
        draw.rectangle([0, y0 + 4, W, y0 + 6], fill=(174, 174, 170))
        for b in range(bays):
            x0 = b * bw
            is_balc = (b % 2 == 1)
            wx0, wx1 = x0 + 7, x0 + bw - 7
            wy0, wy1 = y0 + 9, y1 - 5
            v = rng.randint(-8, 10)
            if is_balc:
                # Recessed shaded balcony + glass door + pale balcony parapet
                draw.rectangle([wx0, wy0, wx1, wy1], fill=(108 + v, 118 + v, 124 + v))
                par_y = wy0 + int((wy1 - wy0) * 0.56)
                draw.rectangle([wx0, par_y, wx1, wy1], fill=(218, 217, 212), outline=(182, 182, 178))
            else:
                draw.rectangle([wx0, wy0, wx1, wy1 - 4], fill=(104 + v, 120 + v, 132 + v))
                draw.rectangle([wx0 + 1, wy0 + 1, wx1 - 1, wy0 + (wy1 - wy0) // 2], fill=(126 + v, 142 + v, 154 + v))
                mx = (wx0 + wx1) // 2
                draw.line([(mx, wy0), (mx, wy1 - 4)], fill=(196, 198, 200), width=2)

    add_subtle_grit(img, strength=4, seed=33)
    img.save(os.path.join(OUT_DIR, "county_facade_tower.png"))


if __name__ == "__main__":
    make_res_facade()
    make_shop_facade()
    make_tower_facade()
    print("Generated county backdrop textures in", OUT_DIR)
