# 校园建模过程资料归档（来自原 `sfhp` 项目）

本目录保留原 `sfhp` 项目在实拍 1:1 校园建模过程中沉淀的核心文档、勘察规格、全校布局校核及场景拼装脚本（已去除数 GB 渲染缓存与临时产物）。

## 目录索引

- [HANDOFF.md](HANDOFF.md)：校园 1:1 重构总交接文档（坐标系、数据格式、建模与 QA 规范）。
- [sfhp-README.md](sfhp-README.md)：原合师漫游项目说明与角色模型署名。
- `docs/`：重构计划（`reconstruction-plan.md`）、照片重建说明（`photo-rebuild.md`）、协作页说明与参考截图。
- `recon/`：
  - `regions-plan.md`、`coverage.json`：全校分区规划与实拍照片覆盖统计。
  - `layout/`：全校区建筑布局反投影校核报告（`report.md`、`position-table.md`、`overlay.png` 及 JSON 证据）。
  - `gate/`、`sports/`：校门区与运动场区的逐张照片勘察记录（`survey.md`）、施工规格书（`spec.json`）、标定机位（`cameras.json`）与 QA 报告。
- `tools-scene/`：
  - `assemble.mjs`、`isolate.mjs`、`optimize_glb.mjs`：校园 GLB 拼装与优化脚本。
  - `regions/`：各分区建筑与景观程序化建模源码（校门、东坡湖、中山图书馆、宿舍、教学楼、运动场、食堂等）。
  - `lib/`：基础几何与建筑细部构建库（`glb.mjs`、`details.mjs`、`diagnose.mjs`）。
  - `data/`：`data/campus.js` 编解码与补丁脚本。
  - `qa/`：逐张同机位渲染对比与闪烁检测工具源码。

> 原 `sfhp/photos/` 中的 622 张实景照片未放入本项目，已单独备份至同级目录 `../sfhp-photos-archive/` 供存档。
> 原 `sfhp/tools/scene/film*/` 中的历史视频剪辑说明已归档至 `../hepu-director/docs/sfhp-film-notes/`。
