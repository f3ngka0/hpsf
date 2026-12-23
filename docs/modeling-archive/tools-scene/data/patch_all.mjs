// tools/scene/data/patch_all.mjs
// 从原始 data/campus.js.bak 出发，幂等同步第一轮（东校门+实训大楼+入口大道）与第二轮（东侧校道+宿舍1/2/3号楼+器械室+垃圾池+小卖部）数据
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decode, encode } from "./campus-codec.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = path.resolve(HERE, "../../..");
const SRC_BAK = path.join(BASE, "data/campus.js.bak");
const SRC = fs.existsSync(SRC_BAK) ? SRC_BAK : path.join(BASE, "data/campus.js");
const OUT = path.join(HERE, "..", "out", "campus.all.js");

const data = JSON.parse(JSON.stringify(decode(SRC).data));

function setBuilding(id, patch) {
  const b = (data.buildings || []).find((x) => x.id === id);
  if (!b) return;
  Object.assign(b, patch);
}

function rectFootprint(x0, z0, x1, z1) {
  return [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]];
}

// ==================== Round 1: 东校门 + 实训大楼 + 珠乡园丁的摇篮 ====================
const gateSpot = (data.spots || []).find((s) => s.id === "gate");
if (gateSpot) {
  gateSpot.position = [154.5, -77.5];
  gateSpot.walk = [164.5, -77.5];
  gateSpot.detail = "按实拍与航拍 1:1 重建：对称三退台白灰大理石东立面（12 圆窗）、7m 拱洞、四层白瓷砖西立面与门卫关卡，对齐 z=-77.5 东西中轴。";
  gateSpot.detailRevision = "corridor-photo-1to1-2026-12-13";
}
const trainSpot = (data.spots || []).find((s) => s.id === "training");
if (trainSpot) {
  trainSpot.position = [122.8, -122.4];
  trainSpot.walk = [122.8, -86.0];
  trainSpot.detail = "按 21 张实拍与红字尺寸标注 1:1 重建：27×49m 主体、南侧「实训大楼」门廊与坡道花坛、西侧「图书馆」入口与灰框架、屋顶阶梯与不锈钢大水塔。";
  trainSpot.detailRevision = "corridor-photo-1to1-2026-12-13";
}
setBuilding("gate", {
  position: [149.75, -77.5], width: 9.5, depth: 19.0,
  footprints: [
    [[145.0, -87.0], [154.5, -87.0], [154.5, -81.0], [145.0, -81.0]],
    [[145.0, -74.0], [154.5, -74.0], [154.5, -68.0], [145.0, -68.0]],
  ],
  detailRevision: "corridor-photo-1to1-2026-12-13",
});
setBuilding("training", {
  position: [122.8, -122.4], width: 27.0, depth: 49.0,
  footprints: [[
    [109.3, -146.9], [136.3, -146.9], [136.3, -97.9],
    [128.8, -97.9], [128.8, -91.9], [116.8, -91.9], [116.8, -97.9], [109.3, -97.9],
  ]],
  detailRevision: "corridor-photo-1to1-2026-12-13",
});
setBuilding("entrance-inscription", {
  position: [93.0, -78.2], width: 0.65, depth: 11.5,
  footprints: rectFootprint(92.68, -83.95, 93.32, -72.45),
  detailRevision: "corridor-photo-1to1-2026-12-13",
});
if (data.gateApproach) {
  data.gateApproach.lamps = [[127.8, -83.2], [138.5, -82.8], [144.2, -82.8]];
  data.gateApproach.lampEntities = {
    "127.8000,-83.2000": { id: "lamp-gate-1", name: "校门九球灯 1（实训楼前）" },
    "138.5000,-82.8000": { id: "lamp-gate-2", name: "校门九球灯 2（老灰楼前）" },
    "144.2000,-82.8000": { id: "lamp-gate-3", name: "校门九球灯 3（北塔西侧）" },
  };
  data.gateApproach.revision = 5;
}

// ==================== Round 2: 东侧大王椰子校道 + 学生宿舍 1/2/3 号楼 + 器械室 + 垃圾池 + 小卖部 ====================
setBuilding("dorm-3", {
  position: [61.5, 7.1], width: 56.0, depth: 17.4, height: 16.85,
  footprints: rectFootprint(33.5, -1.6, 89.5, 15.8),
  detailRevision: "dorms-photo-1to1-2026-12-13",
});
// 二号楼按实拍与标注备注纠偏（原 z∈[19.4,29.8] 偏北，实际为 z∈[24.0,34.2] 正对办公楼东墙与教职工车棚）
setBuilding("dorm-2", {
  position: [60.75, 29.1], width: 57.5, depth: 10.2, height: 10.6,
  footprints: rectFootprint(32.0, 24.0, 89.5, 34.2),
  detailRevision: "dorms-photo-1to1-2026-12-13",
});
setBuilding("dorm-1", {
  position: [61.75, 54.3], width: 57.5, depth: 11.0, height: 13.85,
  footprints: rectFootprint(33.0, 48.8, 90.5, 59.8),
  detailRevision: "dorms-photo-1to1-2026-12-13",
});
setBuilding("equipment", {
  position: [79.7, 73.7], width: 9.4, depth: 20.2, height: 4.5,
  footprints: rectFootprint(75.0, 63.6, 84.4, 83.8),
  detailRevision: "dorms-photo-1to1-2026-12-13",
});
setBuilding("garbage-shelter", {
  position: [101.9, 87.5], width: 6.2, depth: 9.4, height: 4.3,
  footprints: rectFootprint(98.8, 82.8, 105.0, 92.2),
  detailRevision: "dorms-photo-1to1-2026-12-13",
});
setBuilding("shop", {
  position: [73.0, 103.6], width: 41.0, depth: 2.8, height: 4.5,
  footprints: rectFootprint(52.5, 102.2, 93.5, 105.0),
  detailRevision: "dorms-photo-1to1-2026-12-13",
});
setBuilding("bulletin-gallery", {
  position: [103.6, 6.2], width: 1.5, depth: 153.2, height: 3.7,
  footprints: rectFootprint(103.0, -70.4, 104.2, 82.8),
  detailRevision: "dorms-photo-1to1-2026-12-13",
});

// ==================== Round 3: 办公楼 + 第一/二教学楼 + 东坡井 + 附中教学楼 + 综合楼 + 南侧宿舍 ====================
setBuilding("office", {
  position: [3.5, 37.9], width: 41.8, depth: 19.2, height: 18.3,
  footprints: rectFootprint(-17.4, 28.3, 24.4, 47.5),
  detailRevision: "central-photo-1to1-2026-12-13",
});
setBuilding("teaching-2", {
  position: [-58.0, 10.25], width: 67.2, depth: 23.9, height: 18.5,
  footprints: [
    [[-91.6, -1.7], [-24.4, -1.7], [-24.4, 10.5], [-91.6, 10.5]],
    [[-91.6, 10.5], [-80.4, 10.5], [-80.4, 22.2], [-91.6, 22.2]],
    [[-35.6, 10.5], [-24.4, 10.5], [-24.4, 22.2], [-35.6, 22.2]],
  ],
  detailRevision: "central-photo-1to1-2026-12-13",
});
setBuilding("teaching-1", {
  position: [-58.5, 49.3], width: 68.8, depth: 10.2, height: 18.0,
  footprints: rectFootprint(-92.9, 44.2, -24.1, 54.4),
  detailRevision: "central-photo-1to1-2026-12-13",
});
setBuilding("well", {
  position: [-25.6, 89.1], width: 5.4, depth: 3.8, height: 2.3,
  footprints: rectFootprint(-28.3, 87.2, -22.9, 91.0),
  detailRevision: "central-photo-1to1-2026-12-13",
});
setBuilding("laboratory", {
  name: "附中教学楼",
  position: [-29.85, 109.4], width: 51.3, depth: 14.0, height: 11.2,
  footprints: rectFootprint(-55.5, 102.4, -4.2, 116.4),
  detailRevision: "central-photo-1to1-2026-12-13",
});
setBuilding("comprehensive", {
  position: [-24.0, 146.0], width: 43.0, depth: 54.0, height: 19.6,
  footprints: [
    [[-15.0, 126.0], [-3.2, 126.0], [-3.2, 172.5], [-15.0, 172.5]],
    [[-45.5, 129.0], [-13.5, 129.0], [-13.5, 141.0], [-45.5, 141.0]],
    [[-45.5, 118.5], [-34.5, 118.5], [-34.5, 129.5], [-45.5, 129.5]],
  ],
  detailRevision: "central-photo-1to1-2026-12-13",
});
setBuilding("dorm-south", {
  position: [53.5, 109.0], width: 80.0, depth: 12.0, height: 11.2,
  footprints: rectFootprint(13.5, 103.0, 93.5, 115.0),
  detailRevision: "central-photo-1to1-2026-12-13",
});
setBuilding("shop", {
  position: [72.7, 103.5], width: 41.4, depth: 1.0, height: 4.4,
  footprints: rectFootprint(52.0, 103.0, 93.4, 104.0),
  detailRevision: "central-photo-1to1-2026-12-13",
});
setBuilding("newspaper-kiosk", {
  position: [12.0, 104.3], width: 2.8, depth: 2.6, height: 3.0,
  footprints: rectFootprint(10.6, 103.0, 13.4, 105.6),
  detailRevision: "central-photo-1to1-2026-12-13",
});
setBuilding("dorm-bottom", {
  position: [4.0, 181.6], width: 50.0, depth: 12.4, height: 14.0,
  footprints: rectFootprint(-21.0, 175.4, 29.0, 187.8),
  detailRevision: "central-photo-1to1-2026-12-13",
});

// ==================== Round 5: 小树林 + 东坡湖 + 荷风拂柳亭 + 东坡亭 + 扁舟亭 + 东坡桥 ====================
setBuilding("pond-pavilion", {
  name: "荷风拂柳亭",
  position: [-144.5, 30.6], width: 5.7, depth: 6.6, height: 6.4,
  detailRevision: "grove-lake-1to1-2026-12-13",
});
setBuilding("tianhan-pavilion", {
  name: "田汉亭",
  position: [-113.4, -6.7], width: 6.6, depth: 6.6, height: 6.5,
  detailRevision: "grove-lake-1to1-2026-12-13",
});
setBuilding("music-pavilion", {
  name: "音乐亭",
  position: [-117.4, -26.6], width: 5.2, depth: 5.2, height: 5.4,
  detailRevision: "grove-lake-1to1-2026-12-13",
});
setBuilding("dongpo", {
  name: "东坡亭",
  position: [-155.0, 86.2], width: 15.8, depth: 17.5, height: 7.8,
  detailRevision: "grove-lake-1to1-2026-12-13",
});
setBuilding("bianzhou", {
  name: "扁舟亭",
  position: [-168.8, 93.8], width: 9.8, depth: 13.6, height: 7.0,
  detailRevision: "grove-lake-1to1-2026-12-13",
});

// ==================== Round 6: 体育馆 + 露天舞台 + 东西小房 + 升旗台 + 400m 操场 + 7 座室外篮球场 ====================
setBuilding("gym", {
  position: [4.7, -13.5], width: 44.2, depth: 23.8, height: 11.7,
  footprints: rectFootprint(-17.4, -25.4, 26.8, -1.6),
  detailRevision: "sports-complex-1to1-2026-12-14",
});
setBuilding("stage", {
  position: [4.7, -31.5], width: 20.0, depth: 12.2, height: 9.8,
  footprints: rectFootprint(-5.3, -37.6, 14.7, -25.4),
  detailRevision: "sports-complex-1to1-2026-12-14",
});

// ==================== Round 10: 饭堂区域（学生食堂 + 橘黄青瓦配房 + 老礼堂与北厅 + 蓝白绿藤长廊 + 西门牌坊 + 西岸配电房） ====================
setBuilding("canteen", {
  name: "学生食堂",
  position: [-234.0, 47.75], width: 40.0, depth: 17.5, height: 10.9, floors: 3,
  footprints: rectFootprint(-254.0, 39.0, -214.0, 56.5),
  detailRevision: "west-canteen-1to1-2026-12-14",
});
setBuilding("canteen-wing", {
  name: "食堂附属平房",
  position: [-233.0, 83.6], width: 37.6, depth: 7.4, height: 5.0, floors: 1,
  footprints: rectFootprint(-252.0, 79.8, -214.2, 87.2),
  detailRevision: "west-canteen-1to1-2026-12-14",
});
setBuilding("staff-activity", {
  name: "原教工活动中心 / 礼堂北厅",
  position: [-231.15, 95.2], width: 32.7, depth: 13.6, height: 8.1, floors: 1,
  footprints: rectFootprint(-247.5, 88.4, -214.8, 102.0),
  detailRevision: "west-canteen-1to1-2026-12-14",
});
setBuilding("hall", {
  name: "老礼堂",
  position: [-231.5, 109.9], width: 35.0, depth: 15.4, height: 9.7, floors: 1,
  footprints: rectFootprint(-249.0, 102.2, -214.0, 117.6),
  detailRevision: "west-canteen-1to1-2026-12-14",
});
setBuilding("dining-wash", {
  name: "食堂露天洗手池",
  position: [-229.8, 62.2], width: 20.8, depth: 3.55, height: 3.0, floors: 1,
  footprints: rectFootprint(-240.2, 60.4, -219.4, 64.0),
  detailRevision: "west-canteen-1to1-2026-12-14",
});
setBuilding("dining-pergola", {
  name: "临湖蓝白绿藤长廊",
  position: [-200.0, 82.5], width: 4.0, depth: 43.4, height: 3.6, floors: 1,
  footprints: rectFootprint(-202.0, 60.8, -198.0, 104.2),
  detailRevision: "west-canteen-1to1-2026-12-14",
});
setBuilding("dining-west-gate", {
  name: "西门牌坊（合浦县东坡亭景区）",
  position: [-247.3, 126.8], width: 2.4, depth: 11.4, height: 7.8, floors: 1,
  footprints: rectFootprint(-248.5, 121.1, -246.1, 132.5),
  detailRevision: "west-canteen-1to1-2026-12-14",
});

// ==================== Round 11: 中山图书馆 + 北侧教工宿舍 1~7 + 艺术楼 + 东教工宿舍 + 12层教师公寓（全校 100% 闭合！） ====================
setBuilding("library", {
  name: "中山图书馆",
  position: [-181.96, -28.0], width: 18.0, depth: 10.6, height: 11.2, floors: 2,
  detailRevision: "zhongshan-library-1to1-2026-12-14",
});
for (const tid of ["teacher-1", "teacher-2", "teacher-3", "teacher-4", "teacher-5", "teacher-6", "teacher-7"]) {
  setBuilding(tid, { detailRevision: "north-dorms-1to1-2026-12-14" });
}
setBuilding("west-fitness", { name: "湖西羽毛球健身场", detailRevision: "zhongshan-library-1to1-2026-12-14" });
setBuilding("teacher-east", { name: "操场北侧教工宿舍", floors: 9, height: 27.1, detailRevision: "northeast-1to1-2026-12-14" });
setBuilding("art", { name: "艺术楼", floors: 5, height: 19.0, detailRevision: "northeast-1to1-2026-12-14" });
setBuilding("apartments-tower", { name: "教师公寓", floors: 12, height: 36.5, detailRevision: "northeast-1to1-2026-12-14" });
const libSpot = (data.spots || []).find((s) => s.id === "library");
if (libSpot) {
  libSpot.detail = "按 29 张实拍与航拍 1:1 重建：合浦县文物保护单位民国西洋两层白墙建筑、薄荷绿百叶窗、南面双层方柱门廊与镂空花窗、北面半圆弧拱与小阳台、屋顶采光阁楼与白石宝瓶栏杆。";
  libSpot.detailRevision = "zhongshan-library-1to1-2026-12-14";
}

// 清理全部已重建区域的旧植物数据（全校 13 个区域 100% 闭合，清空所有旧程序化假树！）
const beforePlants = (data.plants || []).length;
data.plants = [];

data.corridorReconstruction = {
  revision: "full-campus-13regions-1to1-2026-12-14",
  scope: "全校 100% 实拍 1:1 重构闭合（东校门—实训大楼—东侧校道—宿舍1~5号楼—办公楼—第一/二教学楼—东坡井—附中教学楼—综合楼—小树林—东坡湖—东坡亭—扁舟亭—东坡桥—体育馆—露天舞台—操场与篮球场—饭堂区与西门牌坊—中山图书馆—北侧教工宿舍1~7号楼—艺术楼—操场北教工宿舍—12层教师公寓）",
  regions: [
    "east-corridor", "east-gate", "training-building",
    "east-avenue", "east-dorms",
    "central-academic", "south-complex",
    "grove-dongpo-lake",
    "sports-complex",
    "west-canteen",
    "zhongshan-library",
    "north-teacher-dorms",
    "northeast-art-apartments",
  ],
  removedOldPlants: beforePlants,
};

const encoded = encode(data);
fs.writeFileSync(OUT, encoded.text);
const check = decode(fs.readFileSync(OUT, "utf8")).data;
console.log(`[patch_all] wrote ${OUT} (${fs.statSync(OUT).size} B)`);
console.log(`[patch_all] plants ${beforePlants} -> ${check.plants.length}`);
console.log(`[patch_all] dorm-2 updated:`, check.buildings.find((b) => b.id === "dorm-2")?.position);
