# tools/scene — 校园场景构建管线（task-2 / task-4）

在 `tools/scene` 目录运行（依赖装在这里）。

## 命令

```powershell
cd D:\code\sfhp\tools\scene

# 1) 构建：legacy GLB -> 移除 gate/guard-booth -> 追加 regions/gate.mjs -> out/campus.glb(.gz.js)
node assemble.mjs
node assemble.mjs --shift-z -2.5      # 门区整体平移（layout 最终定案前对照用）
node assemble.mjs --regions gate --remove gate,gate-approach --no-compress   # 调试用
node assemble.mjs --encoding base64                                           # 兼容编码

# 2) 验证：Playwright(Edge) 打开 8123，拦截 /models/campus.glb.gz.js 返回 out 包（站点文件不动）
node verify_load.mjs --tag v1
node verify_load.mjs --no-intercept --tag legacy        # 对照：线上旧包
#   -> out/verify_<tag>.json + out/verify_<tag>_*.png
#   机位：spec.cameras[1] / aerialCameras A6(A1) / spec.cameras[7][0] + 题字特写
#   另出 out/verify_<tag>_flicker.png（同机位 0.0004rad 微抖动的差异图）

# 4) 构建自检（assemble 内自动执行）：新增门区三角形中的共面重复面
cat out/diagnose_gate.json

# 3) data/campus.js 重编码 roundtrip（只读 data/campus.js，输出 out/campus.roundtrip.json）
node data/campus-codec.mjs
```

## 文件

| 文件 | 作用 |
| --- | --- |
| `lib/glb.mjs` | three.js 几何 → gltf-transform 图元；材质工厂（颜色/粗糙度/金属度/透明/自发光/贴图）；PNG→纹理（TextureInfo 的 wrap/filter）；盒/圆柱/挤出/车削/管/形状/拱带/弧拱墙/圆角牌匾；`addPart` 命名节点 |
| `regions/gate.mjs` | 东校门区 v1（按 recon/gate/spec.json）：局部坐标原点=东立面/门洞中线，`REGION.anchor=(154,0,-75)`；南墩/北塔/段弧拱/题字带/圆窗/切角窗/竖铜牌/伸缩门/道闸/岗亭 + 门内外地面/减速带/花池/绿篱 |
| `lib/details.mjs` | 细节件库：圆窗洞(凹入+内壁)、方窗、空调、立面分缝、五球灯、岗亭、道闸、圆花池、公告牌、伸缩门、文字牌匾 |
| `lib/diagnose.mjs` | 共面重复三角形自检（构建时输出 `out/diagnose_gate.json`） |
| `assets/gate/make_textures.py` | 生成题字/落款/5 块竖铜牌/公告牌/marble photo tile 等 PNG |
| `assemble.mjs` | 读 `../_campus.glb`（缺省时从 `campus.legacy.gz.js` 解出）→ meshopt 解码 → 按节点名移除 → 追加 `regions/*`（group 用 REGION.anchor/rotationDeg 定位）→ 共面自检 → `prune()` → `meshopt()` → 写 `out/campus.glb` + `out/campus.glb.gz.js`（gzip-b91 包装） |
| `verify_load.mjs` | Playwright 拦截模型包 → 等 `__CAMPUS__.ready` → 统计网格/三角形/材质 → 固定机位截图 + `verify.json` |
| `data/campus-codec.mjs` | `data/campus.js` 的 basE91+gzip 解码/重编码；`roundtrip()` 深比较并写 `out/campus.roundtrip.json` |
| `inspect_legacy.mjs` | 列出 legacy GLB 节点/材质/包围盒 |
| `qa/baseline.mjs` | lead 提供的机位渲染样例，可复用其相机摆位方式 |

## 约定

- 世界坐标：x 东、y 上、z 南（-z 北）；校门朝 +x。所有几何按米直接写世界坐标，节点名独立便于 QA。
- 新材料名前缀 `gate2-`，避免与 legacy 材质冲突（legacy 中 `stone/ivory/tile/...` 等名字会被引擎自动生成 UV/贴图，不要复用）。
- 大理石贴图用 `assets/gate/marble_photo_tile.png`（由 photo-tex/marble_white.jpg 提亮+镜像无缝化），不要直接 REPEAT 原始裁切图（会把板缝平铺成黑格）。
- 贴图：`material(..., { map, wrap, uvFlipV })`。glTF 纹理 v=0 在图顶，文字牌匾的 PlaneGeometry 需要 `uvFlipV: true`（已验证）。
- 只写 `tools/scene/**`；`models/`、`data/`、`assets/` 由 lead 集成。
