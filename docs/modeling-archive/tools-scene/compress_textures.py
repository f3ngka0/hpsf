# tools/scene/compress_textures.py
# Batch WebP texture compression + shelf-packed 2048x2048 sign/plaque atlases with 4px edge bleed.
import json
import os
import sys
from PIL import Image


def clamp_pad_paste(atlas: Image.Image, tile: Image.Image, dx: int, dy: int, pad: int):
    w, h = tile.size
    atlas.paste(tile, (dx, dy))
    if pad <= 0:
        return
    # Top & bottom edge bleed
    top = tile.crop((0, 0, w, 1)).resize((w, pad), Image.Resampling.NEAREST)
    bot = tile.crop((0, h - 1, w, h)).resize((w, pad), Image.Resampling.NEAREST)
    atlas.paste(top, (dx, dy - pad))
    atlas.paste(bot, (dx, dy + h))
    # Left & right edge bleed (including corners from already-padded vertical strip)
    strip_l = atlas.crop((dx, dy - pad, dx + 1, dy + h + pad)).resize((pad, h + pad * 2), Image.Resampling.NEAREST)
    strip_r = atlas.crop((dx + w - 1, dy - pad, dx + w, dy + h + pad)).resize((pad, h + pad * 2), Image.Resampling.NEAREST)
    atlas.paste(strip_l, (dx - pad, dy - pad))
    atlas.paste(strip_r, (dx + w, dy - pad))


def build_atlas(spec: dict):
    W = int(spec["width"])
    H = int(spec["height"])
    use_alpha = bool(spec.get("hasAlpha", False))
    mode = "RGBA" if use_alpha else "RGB"
    bg = (0, 0, 0, 0) if use_alpha else (210, 210, 205)
    atlas = Image.new(mode, (W, H), bg)
    for item in spec["items"]:
        img = Image.open(item["srcPath"]).convert(mode)
        dw, dh = int(item["dstW"]), int(item["dstH"])
        if img.size != (dw, dh):
            img = img.resize((dw, dh), Image.Resampling.LANCZOS)
        clamp_pad_paste(atlas, img, int(item["dstX"]), int(item["dstY"]), int(item.get("pad", 4)))
    q = int(spec.get("quality", 80))
    if use_alpha:
        atlas.save(spec["outPath"], "WEBP", quality=q, alpha_quality=int(spec.get("alphaQuality", 90)), method=6)
    else:
        atlas.save(spec["outPath"], "WEBP", quality=q, method=6)


def compress_one(spec: dict):
    img = Image.open(spec["srcPath"])
    has_alpha = False
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        mn, _ = rgba.getchannel("A").getextrema()
        if mn < 250:
            has_alpha = True
            img = rgba
        else:
            img = rgba.convert("RGB")
    else:
        img = img.convert("RGB")

    max_dim = int(spec.get("maxDim", 512))
    w, h = img.size
    if max(w, h) > max_dim:
        scale = max_dim / float(max(w, h))
        nw = max(4, int(round(w * scale)))
        nh = max(4, int(round(h * scale)))
        img = img.resize((nw, nh), Image.Resampling.LANCZOS)

    q = int(spec.get("quality", 78))
    aq = int(spec.get("alphaQuality", 90))
    if has_alpha:
        img.save(spec["outPath"], "WEBP", quality=q, alpha_quality=aq, method=6)
    else:
        img.save(spec["outPath"], "WEBP", quality=q, method=6)


def inspect_sizes(paths: list):
    out = {}
    for p in paths:
        try:
            with Image.open(p) as im:
                has_a = False
                if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
                    mn, _ = im.convert("RGBA").getchannel("A").getextrema()
                    has_a = mn < 250
                out[p] = {"w": im.size[0], "h": im.size[1], "alpha": has_a}
        except Exception:
            out[p] = {"w": 256, "h": 256, "alpha": False}
    return out


def main():
    job_path = sys.argv[1]
    with open(job_path, "r", encoding="utf-8") as f:
        job = json.load(f)
    mode = job.get("mode", "run")
    if mode == "inspect":
        res = inspect_sizes(job["paths"])
        with open(job["outJson"], "w", encoding="utf-8") as f:
            json.dump(res, f)
        return
    for a in job.get("atlases", []):
        build_atlas(a)
    for c in job.get("compress", []):
        compress_one(c)


if __name__ == "__main__":
    main()
