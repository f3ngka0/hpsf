# -*- coding: utf-8 -*-
"""Extract rectified photo textures from gate-area photos for 1:1 material use."""
import os, json, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

BASE = r"D:\code\sfhp"
OUT = os.path.join(BASE, "tools", "scene", "assets", "photo-tex")
os.makedirs(OUT, exist_ok=True)

P = {
    "p1": r"标注整理\校门\NR8AVjViQ1FBNE1EWTROREV5TWpBTk90cGp3SEtPQ1EhIQUAcXVuZ3o!.jpeg",
    "p3": r"标注整理\校门\NR8AVjViQ1FBNE1EWTROREV5TWpBV090cGp4eW9NQ1EhIQUAcXVuZ3o!.jpeg",
    "p7": r"标注整理\校门\NR8AVjViQ1FBNE1EWTROREV5TWpBYU90cGpnbUhUQ0EhIQUAcXVuZ3o!.jpeg",
    "p9": r"标注整理\校门\NR8AVjViQ1FBNE1EWTROREV5TWpBZU90cGp1Li5tQ0EhIQUAcXVuZ3o!.jpeg",
    "a0459": r"标注整理\航拍\DJI_0459_f2_00h00m07s.jpg",
}

def load(key):
    p = os.path.join(BASE, P[key])
    im = cv2.imdecode(np.fromfile(p, dtype=np.uint8), cv2.IMREAD_COLOR)
    if im is None:
        raise SystemExit("cannot read " + p)
    return im

def warp_quad(im, quad, outw, outh):
    src = np.float32(quad)
    dst = np.float32([[0, 0], [outw, 0], [outw, outh], [0, outh]])
    M = cv2.getPerspectiveTransform(src, dst)
    return cv2.warpPerspective(im, M, (outw, outh), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)

def save(name, img, meta, records):
    path = os.path.join(OUT, name + ".jpg")
    cv2.imwrite(path, img, [cv2.IMWRITE_JPEG_QUALITY, 92])
    # also png for alpha uses later
    records.append({"name": name, "source": meta["src"], "quad": meta.get("quad"), "note": meta.get("note", ""), "size": [int(img.shape[1]), int(img.shape[0])]})
    print("wrote", name, img.shape[1], "x", img.shape[0])

records = []

# p9: grey marble strip above black plinth, and black plinth
im9 = load("p9")
save("marble_grey", warp_quad(im9, [(1600, 660), (2100, 660), (2100, 770), (1600, 770)], 1000, 220), {"src": P["p9"], "note": "门楼内侧大理石横条（无牌匾/窗）"}, records)
save("plinth_black", warp_quad(im9, [(1560, 775), (2100, 775), (2100, 860), (1560, 860)], 1080, 170), {"src": P["p9"], "note": "黑色石材基座"}, records)

# p1: left pier marble, asphalt, speed bump
im1 = load("p1")
save("marble_white", warp_quad(im1, [(5, 300), (160, 300), (160, 850), (5, 850)], 310, 1100), {"src": P["p1"], "note": "左墩白石大理石（纹路清楚）"}, records)
save("asphalt_road", warp_quad(im1, [(700, 1100), (1000, 1100), (1000, 1310), (700, 1310)], 600, 420), {"src": P["p1"], "note": "门外沥青路面"}, records)
save("speed_bump", warp_quad(im1, [(390, 1352), (770, 1352), (770, 1435), (390, 1435)], 760, 166), {"src": P["p1"], "note": "黄黑橡胶减速带"}, records)

# p3: white ceramic tile wall, red roof tile, brick pavers, palm bark, poster wall, pilaster
im3 = load("p3")
save("ceramic_white", warp_quad(im3, [(700, 0), (1500, 0), (1500, 300), (700, 300)], 1600, 600), {"src": P["p3"], "note": "红瓦楼白色小瓷砖墙（砖缝清楚）"}, records)
save("roof_red_tile", warp_quad(im3, [(980, 405), (1480, 405), (1480, 560), (980, 560)], 1000, 310), {"src": P["p3"], "note": "红色琉璃瓦屋面"}, records)
save("pavers_brick", warp_quad(im3, [(110, 1200), (620, 1200), (620, 1560), (110, 1560)], 1020, 720), {"src": P["p3"], "note": "红灰拼砖地面"}, records)
save("palm_bark", warp_quad(im3, [(235, 320), (420, 320), (420, 1300), (235, 1300)], 370, 1960), {"src": P["p3"], "note": "棕榈树干皮纹（近距）"}, records)
save("poster_wall", warp_quad(im3, [(1760, 850), (2090, 850), (2090, 1200), (1760, 1200)], 660, 700), {"src": P["p3"], "note": "红瓦楼底层黑色宣传画墙"}, records)
save("pilaster_tile", warp_quad(im3, [(430, 480), (580, 480), (580, 980), (430, 980)], 300, 1000), {"src": P["p3"], "note": "红瓦楼白瓷砖壁柱"}, records)

# p7: concrete plaza, hedge, planter brick ring
im7 = load("p7")
save("concrete_plaza", warp_quad(im7, [(150, 1250), (1150, 1250), (1150, 1560), (150, 1560)], 2000, 620), {"src": P["p7"], "note": "门内广场混凝土（伸缩缝/污渍/裂缝）"}, records)
save("hedge_leaf", warp_quad(im7, [(280, 900), (440, 900), (440, 1020), (280, 1020)], 320, 240), {"src": P["p7"], "note": "绿篱叶面"}, records)
save("planter_brick", warp_quad(im7, [(1470, 880), (1700, 880), (1700, 965), (1470, 965)], 460, 170), {"src": P["p7"], "note": "圆形棕榈花池红砖边"}, records)

# p9: blue notice board / kiosk / old grey wall details (optional)
im9 = load("p9")
save("old_grey_wall", warp_quad(im9, [(720, 120), (1030, 120), (1030, 500), (720, 500)], 620, 760), {"src": P["p9"], "note": "门后旧灰楼墙面（水泥/旧窗）"}, records)
save("kiosk_blue", warp_quad(im9, [(40, 470), (420, 470), (420, 760), (40, 760)], 760, 580), {"src": P["p9"], "note": "蓝白岗亭"}, records)

json.dump(records, open(os.path.join(OUT, "sources.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

# contact sheet
fs = [os.path.join(OUT, r["name"] + ".jpg") for r in records]
cols = 4
cell = 320
lbl = 28
rows = (len(fs) + cols - 1) // cols
sheet = Image.new("RGB", (cols * cell, rows * (cell + lbl)), (235, 235, 232))
d = ImageDraw.Draw(sheet)
font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 13)
for i, f in enumerate(fs):
    r, c = divmod(i, cols)
    x, y = c * cell, r * (cell + lbl)
    im = Image.open(f).convert("RGB")
    w, h = im.size
    s = min(cell / w, cell / h)
    im = im.resize((max(1, int(w * s)), max(1, int(h * s))), Image.LANCZOS)
    sheet.paste(im, (x + (cell - im.width) // 2, y + (cell - im.height) // 2))
    d.text((x + 4, y + cell + 4), os.path.basename(f), font=font, fill=(20, 30, 20))
sheet.save(os.path.join(BASE, "tools", "scene", "out", "photo_tex_sheet.jpg"), quality=90)
print("contact sheet ok")
