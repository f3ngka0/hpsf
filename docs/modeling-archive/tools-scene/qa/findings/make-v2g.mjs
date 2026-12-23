// v2g 终验 findings：以 v2 为底稿，覆盖本轮已复核的机位/门楼差异。
// 只写 findings JSON，不改场景/相机。
import fs from "node:fs";

const here = "tools/scene/qa/findings";
const base = JSON.parse(fs.readFileSync(`${here}/校门.v2.json`, "utf8"));
base.scene = "v2g";
base.basis =
  "v2g 终验（真实站点，非 out 候选）。model=models/campus.glb.gz.js（10,711,815 B，14:15）；cameras=gate-v3；calibration=gate.survey.qa.json；" +
  "site http://127.0.0.1:8123 实站渲染；zfight/geometry 均为 v2g 实跑。";
base.notes = [
  "v2g 是真实站点终验；p4/p5/p6 新增 env 报栏楼与三个机位冲突，新增 P0。",
  "lead 更正继续有效：p9 右侧是门卫值班室南立面；p8 右侧是 legacy north-boundary-wall 保留段；gate2-white 等合并 bbox 的相机碰撞不是实际穿模。",
  "p4 西立面外 2.3m、p5 在楼平面内、p6 东立面外 1.5m；三张实拍都是开敞棕榈广场/题字墙，不是贴脸墙。判断为楼位/体量问题，不建议为三张同时改 spec。",
  "p1 绿带/拱腹斑马纹已消失，构图 fov80 可用；大理石仍偏白、拱腹仍偏深棕、低模棕榈是已知非 P0。",
  "p8 的 8.08% 差异主要来自红砖带/花池高频 moiré，不是 8% 的几何 z-fighting；p4 29.25% 因贴脸海报墙，不具 zfight 代表性。",
];
base.p0 = [
  "P0-1 [4][5][6] 机位与 env 报栏楼冲突：楼体 x101..106.5/z-81..-59 压住 p4 西侧 2.3m、p5 平面内、p6 东侧 1.5m；三张实拍均为开敞棕榈广场/题字墙。优先复核楼位（x/z），不要改 spec。",
  "P0-2 [9] 门卫室 5 块纯黄方块无铜色/字/边框；墨绿玻璃窗只剩白框；门/闸机/蓝亭/蓝牌仍缺。体块正确，不要拆 geom。",
  "P0-3 [8] 办公楼/道闸区未重建：旧实训楼仍占前景，道闸/红白杆/行人闸机/蓝亭/蓝牌全缺；右侧 legacy 北墙为保留内容。",
  "P0-4 [3][6] 红瓦小楼/题字墙仍缺；v2g 题字墙被 p6 报栏楼遮挡，无法单独验收；依赖相邻区域。",
  "P0-5 zfight 仍偏高：[8]8.08%、[3]11.69%、[2]3.27%，热点以红砖带/花池贴图 moiré 为主；p4 的 29.25% 是贴墙冲突，不作为材质回归。",
];

const p4 = base.shots["4"];
p4.subject = "门内广场西北望（棕榈/办公楼/白楼群）";
p4.verdict = "fail";
p4.problemKinds = ["几何问题", "标定问题", "依赖相邻区域未重建"];
p4.differencesByCategory = {
  建筑主体: [
    "env 报栏楼西立面（贴海报）距机位约 2.3m，占满画面；实拍是开敞棕榈广场/白楼群，无贴脸建筑。",
    "门楼、旧灰楼、白瓷砖楼、办公楼均被墙遮挡，无法按实拍比较。",
  ],
  地面与铺装: ["墙面/墙脚占满前景；实拍沥青+树池+路缘不可见。"],
  植物花池: ["实拍粗棕榈/苏铁/灌木被墙完全遮住，只剩墙边极窄缝隙。"],
  相机标定: [
    "v3 机位 (98.73,-60.32)/yaw59.9 位于报栏楼西立面外 2.3m；yaw 本身对准广场，但楼体落位在视轴内，属相机-建筑冲突而非单纯标定误差。",
  ],
};
p4.issues = {
  clipping: ["报栏楼西立面 2.3m 贴脸入画，门楼/广场被完全遮挡。"],
  zfight: ["29.25% 为贴脸海报墙+高频纹理主导，不代表门区材质。"],
  floating: [],
  missingProps: ["开敞棕榈广场", "白楼群/旧灰楼", "树池/路缘"],
};
p4.calibrationNeeded = {
  needed: true,
  fields: ["x", "z"],
  reason: "三机位均撞同一报栏楼；先复核楼位，不建议只改单个 spec 机位",
  applied: "未改 spec；等 lead/勘察确认",
};
p4.dataIssues = ["依赖 env 报栏楼落位；楼位错误遮挡主体"];
p4.note = "相机-建筑冲突，暂不可评；优先楼位。";

const p5 = base.shots["5"];
p5.subject = "门内广场与棕榈道（东北望）";
p5.verdict = "fail";
p5.problemKinds = ["几何问题", "标定问题", "依赖相邻区域未重建"];
p5.differencesByCategory = {
  建筑主体: [
    "机位 (102.59,-64.62) 在报栏楼平面内（x101..106.5/z-81..-59），渲染顶部出现白色梁/楼体，画面不是开敞棕榈道。",
    "实拍应看到棕榈道/白瓷砖楼/门楼边缘；当前被楼体包裹。",
  ],
  地面与铺装: ["铺地/树池被楼体遮挡，仅缝隙可见。"],
  植物花池: ["棕榈道/成熟棕榈不可见。"],
  相机标定: ["p5 在楼体内部，属实际穿模；先解决楼位/体量，改相机不是首选。"],
};
p5.issues = {
  clipping: ["相机在报栏楼平面内，楼体/顶梁遮挡画面。"],
  zfight: [],
  floating: [],
  missingProps: ["开敞棕榈道", "成熟棕榈/树池", "白瓷砖楼"],
};
p5.calibrationNeeded = {
  needed: true,
  fields: ["x", "z"],
  reason: "机位落在楼体内部；需楼位复核或将该机位移出楼体（二选一，先楼位）",
  applied: "未改 spec",
};
p5.dataIssues = ["依赖 env 报栏楼落位；相机在楼体内"];
p5.note = "相机在建筑内，不可评；楼位优先。";

const p6 = base.shots["6"];
p6.subject = "「珠乡园丁的摇篮」题字墙";
p6.verdict = "fail";
p6.problemKinds = ["几何问题", "标定问题", "依赖相邻区域未重建"];
p6.differencesByCategory = {
  建筑主体: [
    "机位 (108.04,-69.44) 在报栏楼东立面外 1.5m，渲染整幅 blank 白墙；题字墙被完全遮挡。",
    "实拍题字墙/金文/碑座在约 18m 外，是画面主体；报栏楼不应站在相机与墙之间。",
  ],
  地面与铺装: ["白墙墙脚占满前景；无题字墙前混凝土板/草带。"],
  植物花池: ["实拍两棵大樟树/榕树/红灌木带不可见。"],
  相机标定: ["yaw296 指向题字墙，但楼体落在视轴上；属相机-建筑冲突。"],
};
p6.issues = {
  clipping: ["报栏楼东立面 1.5m 贴脸，题字墙完全不可见。"],
  zfight: [],
  floating: [],
  missingProps: ["题字墙/碑座/金文", "两棵大樟树/榕树", "红灌木带/路缘"],
};
p6.calibrationNeeded = {
  needed: true,
  fields: ["x", "z"],
  reason: "机位与题字墙之间被报栏楼挡住；先复核楼位，不建议改 spec",
  applied: "未改 spec",
};
p6.dataIssues = ["依赖 env 报栏楼落位；题字墙被遮挡"];
p6.note = "相机-建筑冲突；题字墙不可评。";

const p0 = base.shots["0"];
p0.note = "位置对；最大差异是城市街道/商铺/车辆缺失，以及临街白墙/绿压顶残留；截图仅方位参照。";
p0.differencesByCategory.建筑主体 = [
  "门楼居中/尺度与截图基本一致；两侧白墙/绿压顶是 legacy 边界墙保留段，不是新增翼墙；截图两侧是临街商住楼。",
];

const p3 = base.shots["3"];
p3.note = "非门楼本体；红瓦小楼/宣传栏/红砖铺地仍缺。";

const p1 = base.shots["1"];
p1.verdict = "partial";
p1.note = "v2g 已修绿带/斑马纹；构图可用，剩拱腹颜色/大理石格线/前庭白色/低模棕榈。";
p1.differencesByCategory.建筑主体 = [
  "v2g 门楼完整，双墩/拱/塔宽度接近实拍；顶部橄榄绿横带和拱腹斑马纹已消失。",
  "拱腹仍偏深棕、檐口偏白；大理石偏白且格线过粗/过规整；铜牌/圆窗仍偏小偏暗。",
  "两侧无新增翼墙；右缘 legacy 白墙+绿压顶残段仍在（p8 另有北墙）。",
];
(p1.differencesByCategory.地面与铺装 ||= []).push(
  "底部仍有大面积白色前庭/黑边带，实拍是沥青+黄线+减速带，城市路面被压小。"
);

const p9 = base.shots["9"];
p9.verdict = "partial";
p9.note = "门卫室体块在；v2g 仍是 5 块纯黄方块+空窗，行人门/闸机/蓝亭缺。";
p9.differencesByCategory.建筑主体 = [
  "右侧大白墙=门卫值班室南立面；体块位置正确，不是翼墙/穿模。",
  "5 块牌是纯黄方块，无铜色/字/边框；墨绿玻璃窗只剩白框。",
  "背景旧 7 层住宅/旧树列仍与实拍 8 层办公楼不符。",
];
p9.differencesByCategory.建筑附着物 = [
  "5 块铜牌被纯黄方块代替，无铜色/字/边框；无墨绿框窗/灰纹/黑勒脚/摄像头。",
];

const p8 = base.shots["8"];
p8.note = "右侧为保留的 legacy 北墙；旧实训楼/道闸区未建；zfight 8.08% 以红砖带 moiré 为主。";
p8.differencesByCategory.建筑主体 = [
  "右侧白墙+棕压顶是 legacy north-boundary-wall 保留段，不判门体翼墙/穿模。",
  "左侧旧 8 层实训楼仍占前景；实拍办公楼立面/楼名/蓝雨棚/道闸区未建。",
];
p8.differencesByCategory.地面与铺装 = [
  "前景红砖带+圆花池/低模绿篱，红砖贴图近景跳动（zfight 8.08%）；实拍沥青+黄线+台阶花池，缺斑马线/道闸区。",
];

fs.writeFileSync(`${here}/校门.v2g.json`, JSON.stringify(base, null, 2));
console.log("[done] 校门.v2g.json");
