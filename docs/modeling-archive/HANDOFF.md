# 合浦师范校园 · 实拍 1:1 重构交接文档

> 生成：2026-12-13 10:56（Asia/Shanghai）｜作者：lead｜阶段：管线 + 校门 v1 已完成，团队已按要求停止。
> 这是接手入口：先读本文件，再按 §7 操作；细节以文中引用的文件为准。

## 0. 30 秒速览

- **任务**：以 `标注整理/` 的实拍照片为唯一真值，逐区域推翻错误规划图，在 three.js 场景中 1:1 重建合浦师范校园；环境（地面/铺装/植物/街道家具/附着物/远景）优先于建筑主体。
- **已完成**：可复用的建模/数据/QA 管线；校门区 11 张实拍逐张勘察与尺寸推导（`recon/gate/spec.json`）；校门 v1 几何（`tools/scene/out/campus.glb.gz.js`，0 console error）；11 张逐张 QA 与 z-fighting 实测；全校区布局反投影校核（`recon/layout/`）。
- **当前未完成**：门楼 v1 仍在错误轴线 `z=-75`（应为 `-77.5`）；材质/门洞净空/道具/z-fighting 未修；**v1 包尚未集成到站点**（`models/`、`data/` 仍是旧内容，门 spot 仍为旧位 `-62.5`）。
- **接手第一步**：读 §6 + `tools/scene/out/qa/校门/survey/report.md`，把 spec 做到 v3（尤其 §6.4 四项坐标），再改 `tools/scene/regions/gate.mjs` 的 `REGION.anchor` 到 `(154, 0, -77.5)`，按 §7.2 修材质/净空/z-fight，复跑 §7.3，最后按 §7.4 集成并做真实站点 QA。
- **三条绝不能**：① 不能信旧规划图逐栋位置（只信 `recon/layout/` 修正后的结论）；② 不能只建主体、不查环境与穿模/闪烁；③ 不能跳过逐张照片 QA 直接宣布完成。

## 1. 目标与硬性约束（来自用户，贯穿全程）

1. **实拍为唯一真值**：旧 `data/campus.js` / `models/campus.glb.gz.js` 基于错误规划图，只保留“大致方位”；尺寸、比例、颜色、文字、位置必须能从照片/像素推导出来并记录依据，禁止凭印象补。
2. **1:1 与环境优先**：用户明确“环境比主体更重要”。每区必须建地面起伏、铺装色差/分缝、树/棕榈/花池/灌木、垃圾桶、路灯、宣传栏、空调/晾衣架/管线、天空与周边城市界面；不是一块平板 + 几个盒子。
3. **穿模与闪烁必须排查**：构件互插、树/杆插墙、台阶重叠、道具悬空/陷地；共面/近共面（贴花、瓷砖、路缘、玻璃）导致的 z-fighting。构建时贴花偏移 2–5cm，避免完全共面；交付前用双帧 diff 与包围盒检查。
4. **逐区逐张 QA**：每区完成前看完全部相关实拍（包括 `未标记` 中 ORB 指向本区的照片）；每张同机位渲染、对照实拍、写差异与通过状态；不能只看一两张。
5. **小步闭环**：一次只做一个区域/子区域，至少包含“建 → 渲染 → 对比 → 修正”；未重建区域继续用旧几何兜底，站点始终可用。
6. **中文交付**；UI 不放无意义的解释性小字；结论要可复算（命令/脚本/像素依据/置信度）。
7. 用户已睡觉时自主推进，但现在**团队已被要求停止**；接手者应按用户新指令继续，不要自行唤醒已停止的 agent。

## 2. 工作区、数据源与坐标系

| 项 | 值 |
| --- | --- |
| 工作目录 | `D:\code\sfhp`（Windows / PowerShell / Node 23 / Python 3.13 + PIL + OpenCV / 本机 Edge） |
| 本地站点 | `http://127.0.0.1:8123`，当前由 node 静态服务提供（PID 27012，2026-12-13 11:18 启动，HTTP 200）。若退出，重新执行 `python -m http.server 8123 --bind 127.0.0.1` 即可 |
| DSH Web GUI | `http://127.0.0.1:1659`（本会话 GUI，非项目站点） |
| 实拍图 | `标注整理/`（25 个分类目录 + `标注对照表.csv` + `标注索引.md`）；`photos/` 为同名图片的另一副本/导出 |
| 照片统计（权威） | **1098 张 / 1011 张唯一图 / 84 组 sha256 重复 / 659 张有机位**（656 分类 + 3 未标记）。`docs/reconstruction-plan.md` 写的“1073 张有机位”是旧口算错误，以 `tools/regions.json` 与 `recon/coverage.json` 为准 |
| 未标记 423 张 | ORB 自动归类 322 张、未匹配 101 张（`tools/unmarked_triage.json`；`recon/regions-plan.md` 有逐区数量） |
| 旧场景数据 | `data/campus.js`（base91+gzip 的 JSON：buildings/roads/waterBodies/plants/spots/gateApproach 等） |
| 旧场景模型 | `models/campus.glb.gz.js`（gzip-b91 包装，内含 meshopt 压缩 GLB，13,105,176 B） |
| 其他数据 | `data/prop-assets.js`（263 种道具/植物二进制，含照片派生的棕榈等）、`data/scene-index.json`（摆件索引）、`data/planting-edits.json`、`data/placement-audit.json` |
| 运行引擎 | `assets/campus-engine.js`（打包产物，不可改源码）。对外：`window.__HEPU_ENGINE__`（loadCampusData/createWorld/assetUrl）、`window.__HEPU_SCENE__.world`（scene/camera/renderer/capture()/groundAt()/setMode()/setDroneMode() 等） |
| 站点入口 | `index.html`、`edit.html`；发布到 GitHub Pages（`f3ngka0/hpsf-campus`），README 说明静态部署 |
| 发布元数据 | `scene-manifest.json`（gitCommit/layoutHash/publishedRevision/generatedAt，当前停在 2026-10-13；由发布流程更新，本次未动） |

**坐标系**：x 东、y 上、z 南（-z 北），单位米；门楼朝 +x（东，校门外）。
**相机约定**：yaw 0°=正北、顺时针增大；前向 `(sin yaw, -cos yaw)`；`cam.rotation.order="YXZ"`，`cam.rotation.set(pitch, -yawRad, 0)`；pitch 抬头为正；fov 为 three 的垂直视场。`render.mjs` 已封装。

## 3. 已完成且可复用的工作

### 3.1 建模/数据管线 `tools/scene/`

依赖已装（`three@0.180`、`@gltf-transform/*@4`、`meshoptimizer`、`playwright-core`；Edge 走 `channel:"msedge"`）。在 `tools/scene` 下运行：

| 文件 | 作用 |
| --- | --- |
| `lib/glb.mjs` | three 几何 → gltf-transform 图元；材质/PNG 纹理；盒、圆柱、挤出、车削、管、弧拱、牌匾；`addPart` 命名节点 |
| `lib/details.mjs` | 细节件库：圆窗洞（凹入+内壁）、方窗、空调、立面分缝、五球灯、岗亭、道闸、圆花池、公告牌、伸缩门、文字牌匾 |
| `lib/diagnose.mjs` | 新增几何共面重复三角形自检（构建时写 `out/diagnose_gate.json`） |
| `regions/gate.mjs` | 校门区 v1（351 行）：南墩/北塔/扁拱/题字带/圆窗/切角/竖牌/伸缩门/道闸/岗亭 + 门内外地面/减速带/花池/绿篱；`REGION.anchor=[154,0,-75]`、`removeNodes=["gate","guard-booth"]` |
| `assemble.mjs` | 读 legacy GLB（`../_campus.glb`，缺省从 `campus.legacy.gz.js` 解出）→ meshopt 解码 → 按节点名移除 → 追加 `regions/*`（按 `REGION.anchor` 定位）→ 共面自检 → prune → meshopt → 写 `out/campus.glb` + `out/campus.glb.gz.js`（gzip-b91 包装，与站点同格式） |
| `verify_load.mjs` | Playwright 拦截 `/models/campus.glb.gz.js` 注入 out 包 → 等 `__CAMPUS__.ready` → 统计网格/三角形/材质 → 固定机位截图 + 微抖动 diff，0 console error 才通过；`--no-intercept` 对线上旧包 |
| `data/campus-codec.mjs` | `data/campus.js` 的 base91+gzip 解码/重编码；`roundtrip()` 深比较并写 `out/campus.roundtrip.json`（已验证 deepEqual/sha 一致） |
| `data/patch_gate.mjs` | 门区数据补丁：把 gate spot 改到 spec 位置、walk/描述、补 2 株棕榈、写 `gateReconstruction` 元数据；**输出 `out/campus.gate.js`，不覆盖站点** |
| `assets/photo-tex/` | 实拍裁切贴图（`sources.json` 记录来源/四边形） |
| `assets/gate/` | 题字/落款/铜牌/公告牌/大理石无缝贴图（`make_textures.py` 生成） |
| `assets/legacy-tex/` | 旧 GLB 提取的 22 张 WebP（多为程序化低质，`ground-aggregate` 较好） |
| `qa/` | 见 §3.5 |

**常用命令**（PowerShell，`cd D:\code\sfhp\tools\scene`）：

```powershell
node assemble.mjs                          # 构建 v?（默认 assemble gate）
node assemble.mjs --shift-z -2.5           # 整体平移对照
node assemble.mjs --regions gate --remove gate,gate-approach --no-compress   # 调试
node verify_load.mjs --tag v2              # 拦截注入验证
node verify_load.mjs --no-intercept --tag site   # 验证线上旧包
node data/campus-codec.mjs                 # roundtrip（只读 data/campus.js）
node data/patch_gate.mjs                   # 生成 out/campus.gate.js
```

### 3.2 校门区勘察（task-1，已完成）

- `recon/gate/survey.md`（33.8KB）：11 张照片逐张卡片、比例尺、几何推导、冲突、相机表、v2 修订记录。
- `recon/gate/spec.json`（76KB，v1 + v2 修订）：可施工规格（gate/surroundings/environment/propList/conflicts/openQuestions/cameras/aerialCameras）。
- `recon/gate/cameras.json`（5.4KB）：11 张的 x/z/yaw/h/pitch/fov/aspect/qaWeight + 标定依据。
- `recon/gate/crops/`（37 张）：拱、圆窗、铜牌、题字、材质、街景等裁切，QA 对照用。
- `recon/gate/_scratch/`：像素量测/颜色提取/网格复核脚本与 v3 两张 scratch 图。
- QA 副本：`recon/gate/qa/survey-round1.md`、`survey-report.json`、`survey-contact.jpg`。
- 注意：`spec.coordinateSystem.local` 仍写着旧原点 `(154.0,-75.0)`，而 `gate.position` 已是 `(154.75,-77.5)`；`gate.legacyPosition` 字段为 null（旧位信息在 `gate.position.legacyPosition`）。v3 应统一（见 §7.1）。

### 3.3 校门 v1 几何（task-4，已完成）

- 产物：`tools/scene/out/campus.glb.gz.js`（8,595,013 B；GLB 15,205,736 B）、`out/campus.glb`、`out/diagnose_gate.json`。
- `verify_v1.json`：**ready=true，consoleErrors=[]**，530 meshes / ~2,710,183 tris / 337 materials；相机 (350,340,405)。
- 机位截图：`out/verify_v1_spec_p1.png`、`p0`、`p7`、`a6`、`a1`、`gate_text`；微抖动图 `verify_v1_flicker.png`（0.0004rad，`changedPct=0.144` 是比例，即 14.4%；与 QA 的 ±1cm 指标不同，不可混用）。
- 另有 `out/campus.shift25.glb(.gz.js)`（v1 时代平移 2.5m 的对照包，未使用）。
- `regions/gate.mjs` 已把门楼参数化为局部坐标 group，整体平移只需改 `REGION.anchor` 或 `assemble --shift-z`；不要改 `parts/opening/arch/tower` 内部比例。
- 已知 v1 缺陷：anchor z=-75（应 -77.5）；材质/净空/道具/z-fight 均未修（见 §6）。

### 3.4 逐张 QA 与 z-fighting（task-5，已完成）

工具在 `tools/scene/qa/`，命令见 `qa/README.md`：

- `render.mjs`：按 `tools/regions.json` 分类批量渲染；支持 `--cal`、`--idx`、`--limit`、`--model`（拦截注入）、`--time day`；输出 `manifest.json` + `<idx>_<short>.png`。
- `compare.mjs`：实拍/渲染三联图 + 3 处环境局部裁切 + `report.json/report.md/contact.jpg/index.html`；差异按 7 类（建筑主体/地面铺装/植物花池/街道家具/建筑附着物/天空远景/相机标定）。
- `zfight.mjs`：每机位沿相机右向 ±1cm 两帧，逐像素通道差阈值 18、8px 网格变化密度 >30% 聚热点；输出 `<idx>_zfight.jpg` + `zfight.json`。
- `geometry-checks.mjs`：相机是否落在 mesh bbox、独立小 mesh 落地高差、bbox 相交候选；legacy 合并材质会产生误报（`applicable:false`）。
- 校准：`qa/calibration/gate.json`（legacy）、`gate.survey.json`（v1 勘察相机）、`gate.survey.qa.json`（QA 实际使用，[8] 改 x=139.5）、`library.json`。
- findings：`qa/findings/校门.legacy.json`、`qa/findings/校门.survey.json`、`qa/findings/中山图书馆.legacy.json`。

首轮结果（`tools/scene/out/qa/校门/survey/`，报告 `report.md/report.json`）：

- 11 张：**0 pass / 4 partial（[0][1][2][8]）/ 7 fail（[3][4][5][6][7][9][10]）**。
- problemKinds：材质 9 张、植物道具 11 张、依赖相邻区 10 张、几何 7 张、标定 3 张。
- **正面结论**：门楼的位置基准、总宽/高、拱洞尺寸、南墩/北塔分界在 [0][1][2] 与实拍基本对齐（横向分界误差约 2–4% 画幅）；v1 的形体参数可继续沿用，主要修材质/环境/细节。
- **P0**：深灰重复方块大理石 + 粗黑缝（实拍浅白灰细纹、板缝细弱）；拱顶/题字带上方暗绿横带（实拍无）；拱券深棕带过宽偏绿；圆窗黑平盘无凹入/白窗套；铜牌暗、字号小、右塔牌位不符；金字过平无厚度；红砖带过暗近黑。
- **门洞净空**：门洞内约 2m 白矮墙 + 红压顶横挡（实拍只有 1.75m 伸缩门 + 通透道路）；18 个绿篱球中 z≈-73.2/-76.8 一排 8 个落在 7m 车道内；南排 6 个棕榈花池 z≈-72.7 同样入路；`gate2-booth` local(-7,+5)=world(147,-70) 嵌南墩（bbox x144.5–154, z-71.5…-65.5）。
- **z-fight**：`out/diagnose_gate.json` 20 个共面三角形（全部 `gate2-joint`）；[1]/[2] ±1cm 双帧变化像素 **9.63%**（legacy 基线 1.42%），热点沿分缝/圆窗圈/铜牌边框/井盖格栅分布；目标 [1] <1%。
- **道具/相邻区**：门外 A 字蓝牌 2、蓝展板 3、红灯笼、行人/面包车/摩托缺失；双道闸/行人门/蓝亭不可见；[9] 门卫值班室（白大理石 + 5 铜牌 + 墨绿窗）整栋缺失；[3] 红瓦卷檐小楼、[4][5] 旧灰楼/白瓷砖楼群、[6] 题字墙与跑道、[7] 前景白楼等均仍为旧几何或缺失。
- 相机调整：[8] survey 原 x=149.28 落在新南墩 bbox 内，QA 临时改 x=139.5；其余沿用 cameras.json。

### 3.5 全校区布局校核（task-6，已完成）

`recon/layout/report.md`、`position-evidence.json`、`position-table.md`、`overlay.png`；复算脚本 `tools/analysis/layout.mjs`、`tools/render_overlay.py`。

- **旧图不存在整体平移/旋转/缩放错误**：26 栋高置信楼栋质心偏移中位 `(dx=0.37, dz=0.28)m`、幅值 0.46m，但残差 RMS 14.74m；63 对锚点尺度中位 0.998、旋转中位 -0.1°（IQR 3.8°）。错误是逐栋局部的。
- **唯一确认整体搬迁：东校门 z -62.5 → -77.5（Δz≈-15m，x≈154.75 不变）**。
- 21 栋 A 档“旧轮廓可信”（不等于质心误差 ≤5m）；严格多方向 ≤5m：图书馆 3.5、东坡亭 4.5、东坡井 1.6、露天舞台 2.8、田汉亭 1.6、音乐亭 3.8。
- 6 栋 B 档需局部修正 5–20m：宿舍 1 号楼 8.9、艺术楼 5.1、荷风拂柳亭 9.3、操场北教工宿舍 8.4、洗手长槽 5.4、小卖部 9.4。
- 30 栋 D/未解出（食堂/礼堂复合区、教师公寓、南院等）：证据不足，必须专项，禁止沿用旧图硬摆。
- **不要全局搬移其他楼栋**；重建相邻区时按 `position-table.md` 逐栋处理。

## 4. 校门区可施工数据（spec v1 + v2 修订）

### 4.1 绝对位置与体量

| 项 | 值 | 置信度/依据 |
| --- | --- | --- |
| 门洞中线 / 东立面交点 | **(154.75, -77.5)**；`z` 高置信 ±1.0，`x` 中置信 ±2.5 | 多源：入口大道中线 z≈-77.4；棕榈/路灯以 -77.5 对称；[0][1][8] 方位；DJI 交会 -75.0~-76.9（无人机误差内） |
| 门楼总宽（南北） | **19.0m** = 南墩 6 + 门洞 7 + 北塔 6；`zRange [-87,-68]` | 高 |
| 进深（东西） | **9.5m**（东立面 x=154.75 → 西背 x=145.25） | 高；旧 9.5×20 实心块错误 |
| 南墩 | 高 **12.3m**；`zRange [-74,-68]`（worldCenter -71.0） | 中 |
| 北塔 | 4 层 × 3.3m = **13.2m**；`zRange [-87,-81]`（center -84.0） | 中 |
| 拱上题字带顶 | **11.8m**（低于墩顶约 1.4m） | 中 |
| 黑花岗岩勒脚 | 高 **0.56m**，绕两墩一周 | 高 |
| 门楼占地 | 180.5 m² | — |

局部坐标：原点 = 门洞中线与东立面地面交点；`worldZ = -77.5 + localZ`，`worldX = 154.75 + localX`；local +x 向东（校外），local +z 向南。

### 4.2 拱、塔楼、窗、牌匾

- **门洞**：净宽 7.0m（`zRange [-81,-74]`），起拱线 8.0m，拱顶净高 8.9m，门洞进深 9.5m。
- **拱型**：段弧形扁拱（segmental），矢高 rise **0.9m**，半径 **R=7.26m**，弧心 y≈1.64m；拱券厚 **0.55m**，券面外凸 1.2m。
- **拱腹分两层**：仅拱券内缘 **0.22m 窄边带**为深棕 `#6b5541`；其余拱腹是白灰石材 `#c8c8c6`。不要整片刷深棕。
- **北塔圆洞窗**：可见 6 个（东立面 3 行×2 列），Ø **1.1m**，中心高 **5.4 / 8.3 / 11.5m**，`localZ -5.0 / -6.7`；圆窗横跨 **东立面—东南 45° 切角—南面**三个面，呈斜列成对。
- **东南切角**：45°，宽 **1.0–1.5m**（取 1.2），方盒东南角切去直角边约 0.9–1.1m 的等腰三角形。
- **北塔方窗**：2 处（`localZ -4.3`, y=5.1, 0.9×1.5；`localZ -4.6`, y=7.5, 1.0×1.2）——**与切角几何冲突**，v3 需把窗落到实际切角面/相邻面上（不要贴在切掉的实体里）。
- **南墩**：也有 2 个圆洞窗 Ø1.0m，中心高 6.8/10.5m，`localZ +5.0 / +5.5`；另补竖长方窗 2 处、通高凹缝、分板。
- **压顶**：两级叠涩，第一步外挑 0.45/高 0.45，第二步外挑 0.25/高 0.35。
- **题字**：「合浦师范学校」6 字，带长 **6.5m**、字高 **1.05m**、距地 **9.66–10.71m**，金色氧化偏暗（#b08a3e，metalness 0.7，roughness 0.35）。
- **落款**：「何×昌」3 字，0.90×0.46m，位于题字右下方（9.1–9.56m），颜色深褐近黑 **#4a3520**（非金色）；中字分辨不足，**宁可不刻**，只做 3 个墨迹块占位。
- **4 块竖铜牌**（东立面外挂）：
  - `plq-s1` localZ +5.8（world -71.7），0.72×5.0，y 1.2–6.2（文字仅首 7 字可辨，置信 low）
  - `plq-s2` localZ +3.9（world -73.6），0.60×5.0，y 1.3–6.3（“钦州市合浦师范学校附属初中”）
  - `plq-n1` localZ -5.8（world -83.3），0.60×4.4，y 1.6–6.0（“钦州幼儿师范高等专科学校合浦校区”）
  - `plq-n2` localZ -7.3（world -84.8），0.60×4.2，y 1.9–6.1（“钦州市学前教育职业教育集团”）
- **门内侧小匾**（spec `plq-inner-1..3`）：x=145.15、worldZ -75.1/-74.5/-73.7，木框金字。**注意与 §6.4 的“[9] 值班室独立小房”矛盾**：v3 必须统一归属（这 3 块可能属于门内侧墙/值班室另一面，不可两处都摆）。

### 4.3 环境与道具（spec `surroundings` / `environment` / `propList`）

**道路与地面**

| 项 | 几何 |
| --- | --- |
| 门内棕榈道（东西向） | 宽 7.0m，轴线 z=-77.5，x 154.75→100.5；浅灰水泥，单条黄色中心虚线；两侧红砖人行道 |
| 门外混凝土前庭 | x 154.75→165.5，宽 z 19.0m；与城市道路无高差 |
| 东圩路（城市道路） | 沥青，宽 12m，近门段南北向，路缘石 x≈165.5，中心线 x≈171.5；门楼距路缘约 11.5m |
| 门内广场 | x 95–145，z -94…-60，水泥 |
| 门内南侧人行带 | 红褐透水砖，z -74.0…-71.4（宽 2.6m），浅灰石路缘高 0.12m |
| 门外北侧人行带 | 红砖，x 151–165，z -88.5…-85.0（宽 2.5m） |
| 减速带 | 中心 (162.0,-77.5)，0.35×16.0×0.06m，28 段×0.6m，黑黄铸钢，两端黄色反光带 |
| 门内伸缩门 | 1.75m 高（贯通门洞），不锈钢格栅；v1 只剩底部格栅，需补齐 |
| 道闸 | 进 (148.0,-79.3)、出 (149.5,-75.8)，臂长 3.5m；行人门 (149.0,-73.3)，2.6×1.9m |
| 岗亭 | 门内侧 2.4×2.9×3.0m，蓝基座 `#2f6fb5` + 白夹芯板 + 深色玻璃；**照片判读应在 (≈142.2,-72.4)，即 x<144.5（不能嵌墩）**；v1 的 (147,-72.2) 错误 |
| 门外 A 字牌 | 「校门通道 禁停汽车」与「学校安全疏散通道 禁止车辆占道」，0.75×1.05m，**必须 x>154**（门外）；v1 (151.3,-70.9)/(151.9,-71.2) 落在校园内，错误 |
| 三连蓝展板 | 3 块 0.9×1.25m，**必须 x>154**、门洞北侧（[1] 中在南、展板在北）；spec 原 (151.8,-85.5) 错侧 |
| 横幅/灯笼 | 红底黄字横幅跨门洞 5.6m 高、红灯笼 4–5 个 6.5m 高；节庆临时物，spec 明确“不建模” |

**植物与灯具**

- 门内棕榈三排：东侧南排 z=-72.7、北排 z=-82.3，x 100–150，间距 8.5m；西侧南北向椰道 x=96，z -92…-62，间距 9m。高 12–17m，干径 **0.45m**，每株配直径 0.9–1.1m 的圆形红砖花池/石鼓座。
- 两排主棕榈与灯均以 **-77.5 对称（±4.8m）**；这是门位证据，不是随便的坐标。
- 五球/八球庭院灯 3 盏：`(150.26,-82.79)`、`(129.76,-82.79)`、`(129.76,-72.19)`，高 8.6m，奶白球 Ø0.42m，黄铜弯臂。位置与照片/航拍一致，无需改。
- 2 株苏铁：`(103.5,-69.7)`、`(104,-74.2)`。
- 18 个绿篱球：树池间，间距约 4–5m；必须**移出 7m 车道**，v1 有 8 个落在路里。
- 门内西南侧另有大樟树/榕树（相邻区，[6] 中出现）。

**街道家具/构筑**

- 红瓦报栏楼（含黑板报长廊）：中心 `(101,-70)`，面朝西，22×5.5×3.4m，红色琉璃筒瓦单坡、白瓷砖墙、连续玻璃报栏（约占层高 2/3）；v1 未建。
- 「珠乡园丁的摇篮」题字墙：中心 `(90.5,-78.0)`，面朝东，长 11.5m、厚 0.5m、面板高 2.6m、顶帽 0.28m；金色行书 7 字 + 落款「林树瑶」（第 4 字「题」疑被铜牌遮挡，置信 low）+ 深色铜牌 1 块；墙脚红花绿篱 1.2m 宽。**旧位 (90.75,-62.75) 偏南 15.3m，必须改。**
- 架空电缆 2–3 条 Ø0.03m 黑线，高 4.5–6.2m、垂度 0.35m，跨 `(150,-84.5)→(168,-70.5)`；用 CatmullRom 细管 3 条即可。
- 井盖、雨水篦、地面切缝/修补色差、轮胎痕：spec environment 有补丁清单，v2 补。
- 门外城市界面：商住楼、店招、雨棚、电线杆、行道树、停放车辆/摩托/行人（[0] 街景）；远景主要靠旧几何 + 新 backdrop，不能留空。

**`propList` 38 项**（`spec.propList[]`，`pos=[x,z]`）：3 灯（pr-01..03）、2 岗亭（pr-04/05，坐标待 v3）、2 道闸（pr-06/07）、行人门（pr-08）、伸缩门（pr-09）、A 字牌 2（pr-10/11，反向待 v3）、蓝展板 3（pr-12..14，反向待 v3）、垃圾桶 2（pr-15/16）、减速带（pr-17）、12 株门区棕榈（pr-18..29）+ 西侧 1（pr-30）、13 个圆花池（pr-31）、18 绿篱球（pr-32）、2 苏铁（pr-33/34）、题字墙（pr-35）、报栏楼（pr-36）、电缆（pr-37）、自行车架（pr-38）。完整字段用 `Get-Content recon/gate/spec.json -Raw | ConvertFrom-Json` 查。

### 4.4 材质基准（spec `gate.materials` + survey §2.5）

| 材质 | 值 |
| --- | --- |
| 白灰大理石薄板 | baseColor `#d8d6d0`，roughness 0.45；实拍浅白灰细纹，板缝细弱；用 `assets/gate/marble_photo_tile.png`（提亮+镜像无缝），不要直接 REPEAT 原始裁切（会成黑格） |
| 黑色花岗岩勒脚 | `#3a3a3c`，roughness 0.5 |
| 拱腹深棕涂装 | `#6b5541`，仅 0.22m 窄边带 |
| 拱腹白灰石 | `#c8c8c6`（v1 的 `gate2-soffit-light` 偏暗，需提亮） |
| 题字贴金 | `#b08a3e`，metalness 0.7，roughness 0.35 |
| 落款 | `#4a3520` 深褐近黑 |
| 铜牌 | 深底金字/深棕底金字，需要提亮、字号加大、正确牌位 |
| 红砖人行带 | 粉红砖人字铺；v1 过暗近黑，需提亮 |
| 圆窗玻璃 | 深绿/近黑玻璃 + 白色窗套 + 凹入 0.12–0.2m |

### 4.5 与旧数据的冲突（`spec.conflicts`）

| id | 结论 |
| --- | --- |
| c1-gate-z | 旧 gate 中心 (154.75,-62.5) 偏南 15.0m；旧 9.5×20 实心块不成立；新 19×9.5 空腔门楼 |
| c2-inscription-wall | 旧题字墙 (90.75,-62.75) → 新 (90.5,-78.0)（[6] 方位差 0.2°，DJI 差 1.4°） |
| c3-old-lamps | 旧 lamps z=-82.79/-72.19 与 -77.5 对称，可沿用 |
| c4-track-position | 旧 track 中心偏西 30–90m；跑道东缘应在 x≈86–88、z≈-80，属运动场区（门区内不建） |
| c5-gate-height | 旧高 15m 错；塔顶 13.2m（±1.0），南墩 12.3m |
| c6-dup-photo | [1][2] 字节相同，只按 [1] 计；[2] qaWeight=0 |
| c7-yaw-contamination | 部分标注 yaw 指向旧门位；[7] 118.1→106.2，[4] 59.9 与新位 62.2 差 2.3°（干净） |

**开放问题（`spec.openQuestions`）**

- q1：东立面 x 是 154.0 还是 156–158？7m 门洞/500px 反推 x≈154.0；题字墙像素宽交叉给 x≈151.8；折中 154.0，误差 ±2.5m。当前 `gate.position.x=154.75` 是沿用旧 x 的占位；v1 区域实际用 154。**未锁定前不要改 x**。
- q2：北塔圆窗 6 还是 8 个？暂定 6，Ø1.1。
- q3：[9] 机位/朝向与画面矛盾；只用于牌匾文字与门内道闸取证（v3 已把它解释为独立值班室的方位问题，见 §6.4）。
- q4：落款中字「何×昌」不清，待更高分辨率或现场。
- q5：题字墙是否双面题字？DJI_0440 与 DJI_0455 两侧都见金字，倾向双面同文，v2 处理。

**相机标定表（`recon/gate/cameras.json`，QA 可直接用）**

| idx | x | z | yaw | h | pitch | fov | qaWeight | 备注 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 0 | 186.19 | -76.38 | 267.5 | 1.6 | 6 | 90 | 0.4 | 手机截图，仅方位 |
| 1 | 169.73 | -79.11 | 255.4 | 1.65 | 5.5 | 55 | 1.0 | 主校核机位 |
| 2 | 169.73 | -79.11 | 255.4 | 1.65 | 5.5 | 55 | 0.0 | 与 [1] 同文件 |
| 3 | 98.03 | -67.61 | 145.9 | 1.65 | 2 | 55 | 0.3 | 红瓦小楼 |
| 4 | 98.73 | -60.32 | 59.9 | 1.65 | 0 | 55 | 0.6 | 广场/灰楼 |
| 5 | 102.59 | -64.62 | 66.4 | 1.65 | 1 | 55 | 0.4 | 广场 |
| 6 | 108.04 | -69.44 | 296.0 | 1.65 | 3 | 55 | 0.3 | 题字墙/跑道 |
| 7 | 98.91 | -91.01 | 106.2 | 1.65 | 0.5 | 55 | 0.7 | 门楼远视 |
| 8 | 149.28 | -70.63 | 337.3 | 1.6 | 3 | 55 | 0.8 | **机位在旧/新墩体内；QA 改 x=139.5；v3 新解见 §6.4** |
| 9 | 158.23 | -72.11 | 0.0 | 1.6 | 2 | 55 | 0.2 | 值班室/牌匾取证 |
| 10 | 100.23 | -147.23 | 83.7 | 1.55 | 0 | 55 | 0.0 | 尺寸参考，非门楼 |

## 5. 当前站点状态与产物（关键：v1 还没上线）

工作区 `git status` 显示 3 个既有修改（**早于本会话的站点内容版本，不是本次 agent 改的**）：

- `M data/campus.js`（293,303 B；解码正常；与 HEAD 的 293,623 B 内容确有差异：buildings/roads/waterBodies/plants 均有改动；plants 347 vs HEAD 350，缺 `dining-tree-2/4`、`plant-091`。gate spot 仍是旧位 `(154.75,-62.5)`，无 `gateReconstruction`）。
- `M models/campus.glb.gz.js`（7,177,769 B；与 `tools/scene/campus.legacy.gz.js` **字节完全相同**，解码 GLB 13,105,176 B、sha256 `fa9b78…e053c1e3c`；即站点仍是旧 GLB 包，只是包装/压缩版本与 HEAD blob 不同）。
- `M data/plan-overlay.svg`（与门区重建无关，未处理）。

**不要 `git checkout` 这三个文件**：`data/campus.js` 与 model 是站点当前可用版本（mtime 2026-12-12 18:11）；HEAD 版本更旧/不同。集成时先备份。

本轮产物（均未集成）：

| 文件 | 说明 |
| --- | --- |
| `tools/scene/out/campus.glb.gz.js` | v1 新区模型包（8.6MB，含新门楼；仍在 z=-75） |
| `tools/scene/out/campus.glb` | 同一 GLB 明文（15.2MB，调试/检查用） |
| `tools/scene/out/campus.gate.js` | 数据补丁（294,175 B；gate spot→-77.5、walk→165.5、+2 株棕榈、gateReconstruction 元数据；基于当前 `data/campus.js`） |
| `tools/scene/out/qa/校门/{legacy,survey}/` | 两轮 QA 全套产物 |
| `tools/scene/out/verify_v1*`、`verify_v1.json` | v1 验证截图/统计 |
| `tools/scene/out/campus.shift25.glb(.gz.js)` | v1 平移 2.5m 对照包（未用，可删） |

**服务器**：`http://127.0.0.1:8123` 仍可访问（当前 node 静态服务 PID 27012；旧 python PID 26392 已退出）。本会话的 PowerShell `curl`/`Invoke-WebRequest` 访问该端口会失败（shell 网络受限），但 Playwright 正常；不要据此判断站点挂了。

## 6. 问题清单（按优先级）

### 6.1 P0：材质/立面（QA 9 张都提到）

1. 大理石贴图呈深灰、重复大块 + 粗黑缝；实拍浅白灰、细纹、板缝细弱（视觉 <2px）。→ 换浅色无缝石材、弱化/删 `gate2-joint` 粗缝（v1 共面 20 个三角形全是它）。
2. 拱券顶/题字带上方有暗绿色横带，实拍没有 → 删。
3. 拱券深棕带过宽/偏绿 → 只保留内缘 0.22m 的 `#6b5541`，其它拱腹提亮到白灰。
4. 圆窗是黑平盘+浅薄环 → 做凹入 0.12–0.2m 窗洞 + 白窗套 + 深绿玻璃；切角窗要落在真实切角面。
5. 铜牌偏暗、字号小、右塔牌位与实拍不符 → 按 §4.2 四块牌位重摆、提亮、字号/字距按裁切。
6. 金字平、无厚度/阴影；落款偏小 → 用 `assets/gate/inscription_gold.png` 的透明字贴面 + 少量外凸/阴影；落款按“墨迹块占位”原则。
7. 门内红砖带过暗近黑 → 提亮到粉红，板缝弱化。
8. v1 的 `gate2-soffit-light` 偏暗；大理石 `gate2-marble` 的 color 需调亮/降对比。

### 6.2 P0：门洞净空与落位

1. **门洞内白矮墙 + 红压顶**：约 2m 高，横挡净空。来源未定位；`REGION.removeNodes` 目前只移 `gate`、`guard-booth`，legacy 的 `gate-approach` 仍在（高度可疑来源）。v2 先用 bbox/toggle（`--remove` 逐个加）定位，再删除或退到两侧；不能靠猜。
2. **伸缩门**：应 1.75m 全高贯通门洞，v1 只剩底部格栅；补全栅片、导轨、机头。
3. **岗亭**：v1 `(147,-72)` 嵌南墩 bbox；照片判读 ≈ `(142.2,-72.4)`，要求 x<144.5。移到墩体西侧外（或按 v3 最终值）。
4. **绿篱/花池**：8 个绿篱球在 7m 车道内（local z≈+1.8），南排 6 个棕榈花池 z≈-72.7 也入路。全部移到路缘外（南侧 z≈-71.4 以外/北侧 z≈-82.6 一带的种植带），花池落地与土壤/路缘收口。
5. **整组轴线**：`REGION.anchor` 从 `(154,0,-75)` 改 `(154,0,-77.5)`；平移后必须重测 [0][1][2]（surveyor 警告：对齐可能退化 ±2–4%）。如果退化明显，再考虑只移棕榈/花池/绿篱/岗亭等环境件而不是门楼（但门楼自身位置已被多源证明为 -77.5，不应为对齐照片而反向退让）。

### 6.3 P1：z-fighting / 穿模 / 道具 / 相机

- **z-fight**：20 个共面三角形（`gate2-joint`）；[1]/[2] ±1cm diff 9.63% vs legacy 1.42%。修法：分缝条外凸 1–2cm 或 `polygonOffset`；圆窗圈、铜牌边框外凸；井盖格栅/路缘同类处理；目标 [1] **<1%**，`diagnose_gate.json` 门区共面 **0**。
- **穿模**：`geometry-checks` 报 [8] 相机在 palm13-trunk/scar 合并 bbox、[9] 在 gate2-joint/dark bbox（bbox 级，需人工确认）；门区红砖带/花池/绿篱与旧跑道、旧题字墙边缘未收口（相邻区未重建）。
- **道具缺失**：门外 A 字蓝牌 2、蓝展板 3、红灯笼、行人 3、灰色面包车、摩托/自行车；门卫蓝亭/双道闸/行人门/入口牌/遮阳棚；[9] 值班室白大理石墙 + 5 铜牌 + 墨绿窗；[8] 道闸机/行人闸机/蓝色入口牌。**道具坐标必须等 v3（§6.4）后再钉死**。
- **相机**：[8] 原机位在墩体内；QA 临时 x=139.5；surveyor 新解 ≈ `(143.2,-78.6,yaw337)`。v3 应采用新解并复核画面（实训大楼 27.5m 宽占 58% → 距离 33–35m；楼心在光轴左 13.7° → 方位 323°）。
- **棕榈质量**：现有 prop 棕榈约 698 verts、干径 ~0.15m；实拍干径 0.4–0.5m、冠幅更大。先调 `palmProfile.trunkRadius`/scale/冠密，必要时做 hero palm 烘焙 GLB；这是 1:1 的关键环境项。
- **地面**：v1 门区红砖带/水泥/沥青拼接处收口、路缘石、排水坡、轮胎痕/修补色差未做全。

### 6.4 相邻区未重建（不能算门楼 v1 失败，但会挡住 QA 通过）

- [3] 红瓦卷檐小楼（两层、转角、翘角、不锈钢宣传栏）仍被旧白墙替代。
- [4][5] 旧图“实训大楼”蓝玻璃高层占约 40% 画幅（实拍是 5 层旧灰泥楼/白瓷砖楼群）；门楼在右缘，旧建筑错位。
- [6] 题字墙旧位差 15.2m、旧 track 偏西 30–90m（跑道铺到前景）；墙后红跑道/白围网/5 层白瓷砖楼未建。
- [7] 前景白楼/红瓦小楼/蓝亭/红灯笼缺失，门楼遮蔽关系错。
- [9] 办公楼/东侧楼、[10] 桃色瓷砖楼入口/地下车库坡道/旧民居仍旧几何。
- 门内广场（x 95–145）与题字墙、报栏楼、跑道、西侧椰道均属相邻区，应按 §7.6 顺序做专项。

### 6.5 v3 交接补充（surveyor-gate 停止前的未写盘结论，重要）

surveyor 原话（`task-7` 停止时）：

1. **岗亭必须 x<144.5**：门楼实体占 `x 144.5–154 / z -87…-68`；v1 的 `(147,-72.2)` 嵌在南墩内；照片判读在南侧 **≈(142.2,-72.4)**。
2. **A 字牌/蓝展板必须 x>154**：v1 的 x≈151.3–151.9 误在校园内；[1] 中 A 字牌在南、三连展板在北。
3. **[9] 值班室是独立小房**（大理石贴面 + 5 铜牌 + 墨绿框窗），在门外前庭北侧、**南立面 z≈-78.5、x≈158.5–168**；朝北拍时它在画面右侧——机位没错，缺的是这栋房。**与 spec `plq-inner-1..3`（x=145.15）冲突，v3 要统一。**
4. **[8] 机位**按实拍反解 ≈ `(143.2,-78.6,yaw337)`；原 `(149.28,-70.63)` 落南墩内。
5. 附带：**anchor z=-77.5 可让 [4] 的标注 yaw 59.9 与实测完全自洽**（72.7°−13.3°），独立支持 -77.5。
6. **风险**：门楼尚未从 -75 平移到 -77.5；平移后 [0][1][2] 对齐可能退化，需复测 ±2–4% 是否仍成立。北塔切角窗、题字墙 z、红瓦楼轴线、[5] yaw（仍差约 20°）未改。

## 7. 接手操作手册（建议顺序）

### 7.1 第一步：spec v3（只改 `recon/gate/`，先别动几何）

- 只做“四项 + 一致性”最小改动：
  1) 岗亭 → `(142.2,-72.4)`（x<144.5），尺寸/颜色沿用；  
  2) 门外 A 字牌/展板 → x>154、[1] 南/北关系；  
  3) 新增 [9] 独立值班室（x 158.5–168、南立面 z≈-78.5；5 铜牌 + 墨绿窗，按 [9] 裁切）；同时把 `plq-inner-1..3` 的归属改到这栋或门内侧实际墙面（不能两处都摆）；  
  4) [8] 机位 → `(143.2,-78.6,yaw337)`（先在 QA 用旧相机/新相机各渲一次，确认构图）。
- 顺手修：`coordinateSystem.local` 旧原点 (154.0,-75.0) 改为实际用的 anchor；`gate.legacyPosition` 字段统一；`cameras.json` 与 `spec.cameras` 同步；`survey.md` 加 v3 修订记录。
- **不要**在这一步改门楼尺寸/拱/牌匾文本；不要重跑全局轴网。
- 可选：给 [4] 用 `z=-77.5` 复核 yaw 59.9；[5] yaw 仍差 ~20°，需要照片角位证据再改，别为了“好看”硬调。
- 验收：`python -c "import json; json.load(open('recon/gate/spec.json',encoding='utf-8'))"` 合法；每个坐标带照片出处/置信度；`gate.mjs` 可直接读常量。

### 7.2 第二步：v2 几何（只改 `tools/scene/`）

1. `regions/gate.mjs`：`REGION.anchor` → `[154, 0, -77.5]`（x 保持 154，先别动；若 v3 锁定 x=154.75 再改，并复测 [1]）。
2. 先清门洞：用 `assemble --remove gate,gate-approach` 试构建 + 渲染，判断白矮墙是否消失；消失则把 `REGION.removeNodes` 加上 `gate-approach`（必要时 `entrance-inscription` 等旧门区节点），但确认新地面已覆盖旧地面，避免空洞。
3. 材质 P0（§6.1 七项）；分缝/圆窗圈/铜牌边框外凸 1–2cm。
4. 净空/落位（§6.2）：伸缩门 1.75m；岗亭/绿篱/花池出车道与墩体；门区地面收口。
5. 道具坐标集中到 `PROPS` 表（便于 v3 整表替换）：门内蓝亭/双道闸/行人门/入口牌/遮阳棚；门外 A 字牌/展板/行人/面包车/摩托；[9] 值班室（若归门区）；电缆/井盖/雨水篦/减速带/路缘。
6. 棕榈：调 `palmProfile.trunkRadius`/冠幅/干高，或做烘焙 hero palm；每株配花池/土面；确保不入路。
7. 构建：`node assemble.mjs`（必要时加 `--remove`），检查 `out/diagnose_gate.json` 门区共面=0，`out/verify_v2.json` consoleErrors=[]。
8. 预期：v2 包仍可保留 legacy 其他区域（除移除节点），体积 ~8.6MB；不要动 `models/`。

### 7.3 第三步：QA round 2

```powershell
cd D:\code\sfhp
node tools\scene\qa\render.mjs --region 校门 --out tools\scene\out\qa\校门\r2 --cal tools\scene\qa\calibration\gate.survey.json --tag survey --model tools\scene\out\campus.glb.gz.js
node tools\scene\qa\zfight.mjs --out tools\scene\out\qa\校门\r2 --model tools\scene\out\campus.glb.gz.js
node tools\scene\qa\geometry-checks.mjs --out tools\scene\out\qa\校门\r2 --model tools\scene\out\campus.glb.gz.js
node tools\scene\qa\compare.mjs --out tools\scene\out\qa\校门\r2 --findings tools\scene\qa\findings\校门.survey.json
```

（`--model` 让 render 拦截注入新包；若接手时已集成站点，去掉 `--model` 直接测真实站点。`compare` 的 findings 可复制 v1 再按新结果改。）

通过线（建议）：
- 11 张中 core 机位 [0][1][2][7][8][9] 至少 partial→pass，且 [1] 不再有净空/材质 P0；
- `zfight` [1] ±1cm 变化 **<1%**；`diagnose_gate.json` 门区共面=0；
- `geometry-checks` 相机 bbox 命中=0（除合并 legacy 的已知误报）；
- 环境逐项（地面/铺装/植物/花池/家具/附着物/远景）有结论，不再“未建”。 
- 人工复核：门楼轮廓/拱洞/塔层/圆窗/铜牌/题字、门内外道路/减速带/棕榈/灯/岗亭/道闸，与实拍逐张对照。

### 7.4 第四步：集成到站点（lead 做，或按同样步骤）

1. 备份：
```powershell
Copy-Item models\campus.glb.gz.js models\campus.glb.gz.js.bak -Force
Copy-Item data\campus.js data\campus.js.bak -Force
```
2. 覆盖（确认 v2 QA 通过后）：
```powershell
Copy-Item tools\scene\out\campus.glb.gz.js models\campus.glb.gz.js -Force
Copy-Item tools\scene\out\campus.gate.js data\campus.js -Force
```
   注意 `campus.gate.js` 必须是最新 `patch_gate.mjs` 基于当前 `data/campus.js` 重跑的产物（若 data 又有改动，重跑）。
3. 真实站点验证（不拦截）：
```powershell
cd D:\code\sfhp
node tools\scene\verify_load.mjs --no-intercept --tag site
node tools\scene\qa\render.mjs --region 校门 --out tools\scene\out\qa\校门\site --cal tools\scene\qa\calibration\gate.survey.json --tag site
```
4. 检查数据：gate spot 在 `(154.x,-77.5)`、plants 349、`gateReconstruction` 存在、门区数据/模型一致；浏览器手动打开 `http://127.0.0.1:8123` 看漫游/雷达/移动端。
5. 发布前：`scene-manifest.json` 的 `generatedAt/publishedRevision` 按站点发布流程更新；`README.md` 的模型体积徽章会从 3.82MB 变 ~8.6MB（如在意需改）；`data/plan-overlay.svg` 若含旧门位需同步（本次未做）。
6. 版本控制：`data/campus.js`、`models/campus.glb.gz.js` 本来就是工作区未提交版本；提交前 `git diff --stat` + 真实站点复核，别把 out 中间包提交。

### 7.5 第五步：其他区域（每区同一闭环）

顺序建议（`recon/regions-plan.md` 有每区照片/机位/ORB 数量）：

1. **Z2 运动场/体育馆/舞台**（64 张 + 22 ORB；[6] 的题字墙/跑道相邻，优先修轨道东缘 x≈86–88、题字墙 (90.5,-78)）；  
2. **Z3 东坡湖/图书馆/亭井塘**（129 张 + 51 ORB；图书馆/东坡亭/东坡井/舞台/田汉亭/音乐亭位置较可信）；  
3. **Z4 教学区**（65 张 + 24 ORB）；  
4. **Z5 东校园区**（78 张 + 19 ORB；综合/实训/艺术/教师公寓，注意 B 档偏移）；  
5. **Z6 生活区**（65 张 + 23 ORB；宿舍/食堂/礼堂复合区属 D 档，需专项）；  
6. 边角/水系/小树林/未标记 423 张（101 张 ORB 未匹配需人工过筛）。

每区开始前：读该区全部实拍 + 航拍/尺寸参考 + `未标记` 中 ORB 指向本区的；产出 `recon/<region>/survey.md + spec.json`（带照片依据/置信度）；再建 `regions/<region>.mjs`；再逐张 QA；跨区边界（道路/水系/围墙/挡土墙/树列）要一起收口，避免拼接穿模。

## 8. 技术细节与坑

### 8.1 引擎/渲染

- 等 `window.__CAMPUS__.ready === true` 再读 `window.__HEPU_SCENE__.world`；`world.capture()` 可能被 rAF 覆盖，QA 必须在同一个 JS 任务内：摆相机 → `renderer.render(scene,cam)` → `domElement.toDataURL()`（`qa/render.mjs` 已封装）。
- `isolate.mjs` 在本环境出现空白渲染（原因未定位），**不要复用**；用 `qa/render.mjs`。
- Playwright 用 `channel:"msedge"`；Edge 已装。站点拦截注入：`page.route('**/models/campus.glb.gz.js', ...)` 返回 out 包。
- `groundAt(x,z)` 可取地面高度；相机 y=`groundAt+h`。门区地面有缓坡/路缘，别假设 y=0。
- 日照/时间：`world.setTime("day")`；QA 默认 day，保证与实拍光照可比。

### 8.2 模型包/数据包格式

- 模型：`window.__HEPU_GLB_META__={encoding:"gzip-b91",bytes,packed,sha256,...}; window.__HEPU_GLB__campus="<b91(gzip(GLB))>";`，GLB 内部 meshopt 压缩（EXT_meshopt_compression）。`assemble.mjs` 输出同格式；切 base64 时 `--encoding base64`。
- 数据：`data/campus.js` 是 `var B="<b91(gzip(JSON))>"` + wrapper；改数据只用 `campus-codec.mjs` 的 `decode/encode`，保留 wrapper；`roundtrip()` 必须 deepEqual。
- 模型节点按名移除：`assemble` 从 `REGION.removeNodes` 收集；当前 gate.mjs 只移 `["gate","guard-booth"]`，**legacy `gate-approach` 仍在**（见 §6.2）。移除节点若承载旧地面/道路，需先确认新几何覆盖。
- 新材质名用 `gate2-` 前缀；不要复用 legacy 材质名（引擎会对 `stone/ivory/tile/...` 自动生成 UV/贴图）。glTF 纹理由 PNG 生成；文字 Plane 需 `uvFlipV:true`（v=0 在图顶）。
- 大理石：用 `assets/gate/marble_photo_tile.png`，不要直接 REPEAT `photo-tex/marble_white.jpg` 原裁切（会把板缝平铺成黑格）。

### 8.3 z-fight/穿模检查

- 构建时 `lib/diagnose.mjs` 的共面重复面自检是硬门槛；分缝/贴花/牌匾边框外凸 1–2cm，或 `polygonOffset`。
- `qa/zfight.mjs` 是启发式（±1cm、阈值 18、8px 网格、30% 热点）；叶片/边缘 1px 位移会误报；看 `kind=flat-shift` 热点并人工确认。
- `qa/geometry-checks.mjs` 对 legacy 合并材质会误报（204/500 mesh X/Z 跨度 >60m），报告里 `applicable:false`；新几何按节点拆分后可逐 prop 判 bbox。
- 检查相机是否落在 mesh bbox 内是穿模最快初筛（[8] 原机位、旧门楼挡 [9] 都是这样发现的）。

### 8.4 Windows/环境

- 在 `tools/scene` 下运行 node（依赖装在那里）；PowerShell 路径用反斜杠；不要把 base91 大字符串读进 shell 变量。
- 本地服务器已运行；shell 网络请求失败不一定代表站点挂了（Playwright 能连）。
- 实拍是 AVIF/JPEG 混合；PIL/OpenCV 处理时注意 `ImageOps.exif_transpose`。
- 照片机位坐标来自标注 CSV；`tools/regions.json` 是权威分类清单（1098）；`annotator-service/data/annotations.json` 少 10 张，不作为主源。
- 旧 `data/campus.js`/`models/` 的未提交修改是站点当前版本；不要 reset/checkout（见 §5）。

## 9. 文件索引（按用途）

| 路径 | 内容 |
| --- | --- |
| `HANDOFF.md` | 本文件 |
| `docs/reconstruction-plan.md` | 早期方案（照片统计“1073”已过期，其余原则仍有效） |
| `recon/coverage.json` | 1098/1011/84 去重与机位统计 |
| `recon/regions-plan.md` | 分区路线图表（Z1–Z7 照片/机位/ORB） |
| `recon/gate/survey.md` | 校门 11 张勘察、尺寸推导、冲突、v2 修订 |
| `recon/gate/spec.json` | 可施工规格（76KB，门楼/环境/道具/冲突/相机） |
| `recon/gate/cameras.json` | 11 张相机标定 |
| `recon/gate/crops/` | 37 张对照裁切 |
| `recon/gate/qa/survey-round1.md` | QA 报告副本 |
| `recon/layout/report.md` | 布局校核结论、A/B/D 档、每栋偏移 |
| `recon/layout/position-table.md` | 58 栋位置全表（重建相邻区必读） |
| `recon/layout/position-evidence.json` | 逐栋证据/射线/置信度 |
| `recon/layout/overlay.png` | 旧轮廓 vs 照片蕴含点俯视对照 |
| `tools/scene/README.md` | 管线命令/约定/文件表 |
| `tools/scene/qa/README.md` | QA 命令/输出/findings 格式 |
| `tools/scene/regions/gate.mjs` | 门楼 v1 实现（351 行；v2 主要改这里） |
| `tools/scene/lib/*.mjs` | 几何/细节/自检库 |
| `tools/scene/assets/{gate,photo-tex,legacy-tex}/` | 贴图素材 |
| `tools/scene/data/{campus-codec,patch_gate}.mjs` | 数据编解码/门区补丁 |
| `tools/scene/out/qa/校门/{legacy,survey}/` | QA 全套产物（report.md/json、compare/env/zfight、contact） |
| `tools/scene/out/verify_v1.json` | v1 验证统计/截图清单 |
| `tools/scene/out/diagnose_gate.json` | 共面自检（v1：20 个 gate2-joint） |
| `tools/regions.json` | 照片分类/机位权威清单（386KB） |
| `tools/unmarked_triage.json` | 423 未标记的 ORB 归类/未匹配 |
| `tools/_campus_decoded.json` | 旧场景解码数据（布局校核输入） |
| `photos/`、`标注整理/` | 实拍图源 |
| `data/campus.js`、`models/campus.glb.gz.js` | 站点当前内容（未集成 v1！） |

## 10. 复用清单（直接拿）

1. **管线**：`assemble.mjs` + `lib/glb.mjs` + `lib/details.mjs` + `lib/diagnose.mjs`（任何区域都能用）。
2. **QA 四件套**：`render/compare/zfight/geometry-checks` + calibration/findings 格式；机位表直接用 cameras.json。
3. **数据编解码**：`campus-codec.mjs`（改 buildings/roads/plants/spots）；`patch_gate.mjs` 作为按区补丁模板。
4. **贴图**：题字/落款/铜牌/公告牌（`assets/gate/`）、大理石无缝、白瓷砖、红瓦、棕榈皮、混凝土、沥青、旧灰墙、绿篱叶（`photo-tex/`；裁偏的 `marble_grey/plinth_black/pavers_brick/planter_brick/kiosk_blue` 暂不用）。
5. **勘察模板**：`survey.md` 的“逐张卡片 + 像素推导 + 冲突/置信度”；`spec.json` 的 gate/surroundings/environment/propList/conflicts/cameras 结构。
6. **布局证据**：`position-table.md`/`position-evidence.json`；不要重新做全校区反投影，除非要动 D 档。
7. **已知结论**：门位 `-77.5`、灯/棕榈对称轴、跑道东缘 x≈86–88、题字墙 `(90.5,-78)`、报栏楼 `(101,-70)`、A/B 档偏移；直接复用。

## 11. 团队/任务板状态（2026-12-13 停止时）

- `lead`：本会话 root；已完成管线/勘察/QA/布局/交接。
- `surveyor-gate`：inactive；`task-1` completed；`task-7`（spec v3）in_progress，停止前给出 §6.4 四项结论但**未写盘**；task-7 未 complete。
- `scene-engineer`：inactive；`task-2` completed；本轮只 claim task-8 后按要求停止，**未改任何文件**；v2 全部未开始；task-8 已释放回 pending。
- `qa-engineer`：inactive；`task-3`/`task-5` completed；QA 工具与两轮产物可用。
- `layout-surveyor`：inactive；`task-6` completed。
- 共享任务板：task-1..6 completed；task-7 in_progress（owner surveyor-gate，已停止）；task-8 pending（可领取）。
- Timeline tree `tree-29d7178b568b0533`：gate-spec-v3、gate-rebuild-v2 已标记 paused（附停止原因/结论）；`gate-qa-r2`、`gate-integrate` pending；新增交接任务。
- 接手时若继续本项目：先按 §7.1 写 v3，再 claim task-7/8；不要让已停止的 agent 自动重启，除非用户明确要求。

## 12. 仍然开放/不确定的点

1. **x=154.0 vs 154.75**：门楼东立面 x 未锁定（±2.5m）；当前区域用 154、spec 用 154.75；v3 需用题字墙/门洞像素交叉定，别为了对齐而改。
2. **白矮墙来源**：尚未定位（`gate-approach` 是首要嫌疑）；v2 用 remove-toggle 实证。
3. **[9] 值班室**的精确尺寸/铜牌顺序/墨绿窗分格，仅凭 [9] 一张照片；需再找航拍/街景（[0]/[10] 可能带到）补证。
4. **[8] 新机位**（143.2,-78.6,yaw337）需渲染确认；旧 QA x=139.5 只是避穿模，不是定案。
5. **棕榈模型**只有低模（698 verts、干径 ~0.15m）；做 hero palm 的工作量未评估。
6. **未标记 101 张**未人工过筛；可能含门区/相邻区的关键照片。
7. **旧 `data/campus.js` 工作区版本**与 HEAD 不同（plants 347 vs 350）；不清楚是前一轮有意的数据修订还是遗留，集成前要确认。
8. **题字墙是否双面**（q5）；**落款中字**（q4）；**北塔圆窗 6/8**（q2）；**[5] yaw**（仍差 ~20°）——都要照片/现场再证，不能猜。
9. **站点发布流程**（`scene-manifest.json`/缓存版本号）未跑通；本次只做本地集成验证。
10. **性能**：v1 包 8.6MB / 15.2MB GLB，移动端加载时间未测；如在意可再 meshopt/纹理压缩，但不能牺牲 1:1 细节。

---

**接手第一句话**：我建议从 §7.1 的 v3 四项坐标开始（只改 `recon/gate/`），同时跑一次“v1 原包 + `--remove gate,gate-approach`”的对照渲染定位白矮墙；确认后再动 `gate.mjs` 的 anchor 与材质。需要我继续时，直接说“继续校门 v2”即可。
