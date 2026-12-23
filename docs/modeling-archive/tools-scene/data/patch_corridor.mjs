// tools/scene/data/patch_corridor.mjs
// 同步更新 data/campus.js 中的东校门、实训大楼、珠乡园丁的摇篮、路灯与走廊植物元数据，
// 输出到 tools/scene/out/campus.corridor.js，并做 roundtrip 校验。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decode, encode } from "./campus-codec.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = path.resolve(HERE, "../../..");
const SRC = path.join(BASE, "data/campus.js");
const OUT = path.join(HERE, "..", "out", "campus.corridor.js");

const data = JSON.parse(JSON.stringify(decode(SRC).data));

// 1) 更新漫游点位 spots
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

// 2) 更新建筑轮廓与中心（供地图/雷达/碰撞一致）
const gateB = (data.buildings || []).find((b) => b.id === "gate");
if (gateB) {
  gateB.position = [149.75, -77.5];
  gateB.width = 9.5;
  gateB.depth = 19.0;
  gateB.footprints = [
    [[145.0, -87.0], [154.5, -87.0], [154.5, -81.0], [145.0, -81.0]],
    [[145.0, -74.0], [154.5, -74.0], [154.5, -68.0], [145.0, -68.0]],
  ];
  gateB.detailRevision = "corridor-photo-1to1-2026-12-13";
}

const trainB = (data.buildings || []).find((b) => b.id === "training");
if (trainB) {
  trainB.position = [122.8, -122.4];
  trainB.width = 27.0;
  trainB.depth = 49.0;
  trainB.footprints = [[
    [109.3, -146.9], [136.3, -146.9], [136.3, -97.9],
    [128.8, -97.9], [128.8, -91.9], [116.8, -91.9], [116.8, -97.9], [109.3, -97.9],
  ]];
  trainB.detailRevision = "corridor-photo-1to1-2026-12-13";
}

const monB = (data.buildings || []).find((b) => b.id === "entrance-inscription");
if (monB) {
  monB.position = [93.0, -78.2];
  monB.width = 0.65;
  monB.depth = 11.5;
  monB.footprints = [[[92.68, -83.95], [93.32, -83.95], [93.32, -72.45], [92.68, -72.45]]];
  monB.detailRevision = "corridor-photo-1to1-2026-12-13";
}

// 3) 路灯（全部 3 盏九球灯均在入口大道北侧）
if (data.gateApproach) {
  data.gateApproach.lamps = [[127.8, -83.2], [138.5, -82.8], [144.2, -82.8]];
  data.gateApproach.lampEntities = {
    "127.8000,-83.2000": { id: "lamp-gate-1", name: "校门九球灯 1（实训楼前）" },
    "138.5000,-82.8000": { id: "lamp-gate-2", name: "校门九球灯 2（老灰楼前）" },
    "144.2000,-82.8000": { id: "lamp-gate-3", name: "校门九球灯 3（北塔西侧）" },
  };
  data.gateApproach.revision = 5;
}

// 4) 清理走廊旧错位植物（已全部在 GLB east-corridor 节点内 1:1 独立重建）
const beforePlants = (data.plants || []).length;
data.plants = (data.plants || []).filter((p) => {
  const pos = p.position;
  if (!Array.isArray(pos)) return true;
  const [x, z] = pos;
  const inCorridor = x >= 85.0 && x <= 168.0 && z >= -149.0 && z <= -60.5;
  return !inCorridor;
});

data.corridorReconstruction = {
  revision: "corridor-photo-1to1-2026-12-13",
  scope: "东校门—入口大道—实训大楼—珠乡园丁的摇篮",
  regions: ["east-corridor", "east-gate", "training-building"],
  removedOldCorridorPlants: beforePlants - data.plants.length,
};

const encoded = encode(data);
fs.writeFileSync(OUT, encoded.text);
const check = decode(fs.readFileSync(OUT, "utf8")).data;
console.log(`[patch_corridor] wrote ${OUT} (${fs.statSync(OUT).size} B)`);
console.log(`[patch_corridor] plants ${beforePlants} -> ${check.plants.length}`);
console.log(`[patch_corridor] gate spot:`, check.spots.find((s) => s.id === "gate")?.position);
console.log(`[patch_corridor] training spot:`, check.spots.find((s) => s.id === "training")?.position);
