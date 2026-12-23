# 机位渲染 / 实拍对照 QA 工具

工作目录：`D:\code\sfhp`；全部命令在仓库根目录执行。依赖 `tools/scene/node_modules` 里的 `playwright-core`（Edge `channel:"msedge"`）。

## 1. 批量渲染

```powershell
# legacy 基线
node tools/scene/qa/render.mjs --region 校门 --out tools/scene/out/qa/校门/legacy --cal tools/scene/qa/calibration/gate.json --tag legacy

# 新几何（survey 标定，cameras.json 直接可当 --cal；也可用校准包装文件）
node tools/scene/qa/render.mjs --region 校门 --out tools/scene/out/qa/校门/survey --cal tools/scene/qa/calibration/gate.survey.json --tag survey
node tools/scene/qa/render.mjs --region 中山图书馆 --out tools/scene/out/qa/中山图书馆/legacy --cal tools/scene/qa/calibration/library.json --idx 0,1,4,7
```

参数：

- `--region 校门`：读 `tools/regions.json` 该分类全部有 `cam` 的照片。
- `--out`：输出目录，缺省 `tools/scene/out/qa/<region>/<tag>`。
- `--cal`：可选相机标定 JSON；缺省读 `tools/scene/qa/calibration/<region>.json`。
  支持 `{defaults, shots:{idx:...}}`、`{shots:[{idx,...}]}`、`{cameras:[...]}` 三种形态。
  可覆盖 `x/z/yaw/h/pitch/fov/aspect/w/hgt/width/height/longEdge/short/subject/note/groups`。
- `--idx 1,7,9` / `--limit N`：抽张。
- `--tag legacy|survey`：写进 manifest 的 scene 名（compar findings 也按此匹配）。
- `--model <js>`：render/zfight/geometry-checks 共用。拦截站点模块请求并注入指定的构建产物（如 `tools/scene/out/campus.v2c.gz.js`），用于同一站点上按版本重跑 QA；不传则用站点当前模型。
- `--time day`：默认 `world.setTime("day")`；站点缺省复用 `http://127.0.0.1:8123`，不通则自起 8124。
- `--longEdge 1600`：渲染长边上限。

约定：`yaw` 0°=北、顺时针；前向 `(sin(yaw), -cos(yaw))`；`pitch` 抬头为正；`fov` 是 three 的垂直视场；相机 y=`groundAt(x,z)+h`。

输出：`manifest.json` + `<idx>_<short>.png`。渲染在同一个 JS 任务内完成“设相机→render→toDataURL”，避免引擎相机控制器在 rAF 中覆写姿态。

## 2. 对照图 + 环境局部裁切 + report

```powershell
node tools/scene/qa/compare.mjs --out tools/scene/out/qa/校门/legacy
node tools/scene/qa/compare.mjs --out tools/scene/out/qa/校门/survey --findings tools/scene/qa/findings/校门.survey.json
```

读 `manifest.json`、`findings/<region>.<scene>.json`（缺省也会找 `<out>/findings.json`）、以及同目录的 `zfight.json` / `geometry-checks.json`。

输出：

- `<idx>_compare.jpg`：左实拍/右渲染同高；顶部 `[idx] 对象/机位/yaw/h/pitch/fov/画幅/组`；底部按 7 类差异（建筑主体/地面与铺装/植物花池/街道家具/建筑附着物/天空远景/相机标定）分行，带 verdict。
- `<idx>_env.jpg`：3 处环境局部对照（默认：地面与铺装 / 植物与花池 / 街道家具与附着物；可在 findings 的 `envCrops:[{label,rect:[x,y,w,h]}]` 覆盖，rect 为归一化比例）。
- `report.json`：`idx, photo, render, verdict, differences[]（带【类别】前缀）, differencesByCategory, calibrationNeeded, issues{clipping,zfight,floating,missingProps}, zfightCheck, geometryCheck, envCompare, dataIssues` + 汇总 `issuesSummary/dataIssuesSummary/geometryChecks/rebuildChecklist`。
- `contact.jpg` / `index.html`：全部对照拼版与目录页。

findings 每张结构（`differences` 也接受旧数组格式）：

```json
{ "shots": { "1": {
  "subject": "...", "groups": ["gate-core"], "verdict": "fail",
  "differencesByCategory": { "建筑主体": ["..."], "地面与铺装": ["..."],
    "植物花池": ["..."], "街道家具": ["..."], "建筑附着物": ["..."],
    "天空远景": ["..."], "相机标定": ["..."] },
  "issues": { "clipping": ["..."], "zfight": [], "floating": ["..."],
              "missingProps": ["..."] },
  "calibrationNeeded": { "needed": true, "fields": ["yaw","fov"], "reason": "...", "applied": "..." },
  "dataIssues": ["..."], "envCrops": [{ "label": "地面", "rect": [0,0.56,1,0.44] }]
} } }
```

## 3. 闪烁 / z-fighting 初筛

```powershell
node tools/scene/qa/zfight.mjs --out tools/scene/out/qa/校门/legacy            # 每侧 1cm，总 2cm
node tools/scene/qa/zfight.mjs --out ... --only 1,3,7 --mm 10
```

对每个机位沿相机右向 ±1cm 各渲染一帧，逐像素求最大通道差（阈值 18），8px 网格变化密度>30% 聚成热点；输出 `<idx>_zfight.jpg`（原图+红色变化掩码+编号框）与 `zfight.json`。
注意：这是启发式初筛，叶片/建筑边缘的 1px 位移也会被标红；`kind=flat-shift` 更接近共面 z-fighting，需看热点图人工确认。共面贴花/瓷砖/路缘/玻璃在重建时应做偏移或 `polygonOffset`。

## 4. 穿模 / 陷地 / 悬空近似检查

```powershell
node tools/scene/qa/geometry-checks.mjs --out tools/scene/out/qa/校门/legacy
```

- 相机是否落在 mesh 包围盒内（最可靠的穿模初筛，如旧门楼挡住 [9]、旧图书馆包住 lib[0]）；
- 独立小 mesh 的 `bbox.min.y` 与 `groundAt` 高差（陷地/悬空候选）；
- 建筑体/道具体 bbox 相交候选。
- legacy GLB 按材质合并（204/500 mesh X/Z 跨度 >60m），道具-建筑精确相交不可判定，报告会写 `applicable:false` 并给限制。新几何按节点拆分后直接重跑。

## 5. 生成 survey 校准包装（新几何用）

```powershell
node tools/scene/qa/calibration/build-gate-survey.mjs
```

把 `recon/gate/cameras.json` 的权威 yaw/h/pitch/fov/aspect 与本地 subject/short/groups 合并为 `tools/scene/qa/calibration/gate.survey.json`，避免同一 idx 两套标定混用。

## 当前基线输出

- `tools/scene/out/qa/校门/legacy/`：11 张 compare + env + zfight + geometry-checks + report.json + report.md
- `tools/scene/out/qa/中山图书馆/legacy/`：4 张抽样同上
