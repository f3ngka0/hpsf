// tools/scene/data/patch_gate.mjs
// 门区数据补丁：门位、漫游点、门口棕榈补齐、牌匾/描述文字。
// 只产出 tools/scene/out/campus.gate.js，不覆盖 data/campus.js。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decode, encode } from "./campus-codec.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = path.resolve(HERE, "../../..");
const SPEC = JSON.parse(fs.readFileSync(path.join(BASE, "recon/gate/spec.json"), "utf8"));
const OUT = path.join(HERE, "..", "out", "campus.gate.js");

function clone(x) { return JSON.parse(JSON.stringify(x)); }

const base = decode(path.join(BASE, "data/campus.js")).data;
const data = clone(base);

// 0) 植物 displayKind 兼容引擎：引擎 jx() 用 displayKind||kind 作为几何类型，
//    但数据里棕榈写成模型 id（palm-1013-...），导致引擎落到默认阔叶树分支，
//    渲染成「细杆+小球冠」而不是椰子树。这里把 displayKind 归一到 kind。
const normalizedPlants = [];
for (const p of data.plants) {
  const kind = p.kind === "palm" ? "coconut" : p.kind;
  if (kind && p.displayKind !== kind) {
    p.displayKind = kind;
    normalizedPlants.push(p.id);
  }
}

// 1) gate spot
const spot = data.spots.find((s) => s.id === "gate");
if (spot) {
  spot.position = [SPEC.gate.position.x, SPEC.gate.position.z];
  spot.walk = [165.5, SPEC.gate.position.z];
  spot.detail = "7 米门洞、总宽 19 米（南墩 6m + 门洞 7m + 北塔 6m）；南墩高 12.3m、北塔 13.2m/4 层；扁弧拱（rise 0.9m，拱顶净高 8.9m），按实拍校正。";
  spot.detailRevision = "gate-spec-v1-2026-12-13";
}

// 1b) gate building footprint：旧数据把门楼拆成南北两段、中心 z=-62.5（偏南 15m）。
//     新门楼是整体 19×9.5m（x 145.25..154.75，z -87..-68），按 spec 校正。
const gateBuilding = data.buildings.find((b) => b.id === "gate");
if (gateBuilding) {
  gateBuilding.position = [SPEC.gate.position.x, SPEC.gate.position.z];
  gateBuilding.width = 19;
  gateBuilding.depth = 9.5;
  gateBuilding.footprints = [[
    [SPEC.gate.position.x - 9.5, -68.0],
    [SPEC.gate.position.x, -68.0],
    [SPEC.gate.position.x, -87.0],
    [SPEC.gate.position.x - 9.5, -87.0],
  ]];
  gateBuilding.localFootprints = [[
    [-9.5, 9.5], [0, 9.5], [0, -9.5], [-9.5, -9.5],
  ]];
  gateBuilding.confidence = "实拍校正：门洞中线 z=-77.5，旧规划 z=-62.5 偏南 15m";
  gateBuilding.detailRevision = "gate-spec-v3-2026-12-13";
}

// 2) gate approach lamps: lamp-1 原 (150.258,-82.793) 与北塔 footprint 冲突，
//    按 spec 西移到 x=142.5；另两盏不动。lampEntities 键随坐标重建。
if (data.gateApproach && data.gateApproach.lamps) {
  data.gateApproach.lamps = [[142.5, -82.793], [129.758, -82.793], [129.758, -72.193]];
  data.gateApproach.lampEntities = {
    "142.5,-82.7928": { id: "lamp-gate-1", legacyId: "gate-lamp-1", name: "校门路灯 1（北塔西侧）" },
    "129.7581,-82.7928": { id: "lamp-gate-2", legacyId: "gate-lamp-2", name: "校门路灯 2" },
    "129.7581,-72.1928": { id: "lamp-gate-3", legacyId: "gate-lamp-3", name: "校门路灯 3" },
  };
  data.gateApproach.revision = 4;
  data.gateApproach.notes = "三盏五球灯按实拍与 DJI_0278 复核；中轴 z=-77.5；灯 1 西移避开北塔。";
}

// 3) 门区棕榈：旧 data 的 8 株在 x111.8/123.8/135.8/147.8，和 gate.mjs 按 spec
//    建的 13 个花池错位（花池在 x101/110/118.5/127/136/145/106/114.5/123/131.5/140/148/96）。
//    按 spec.environment.planting.pl-palm 的 13 个位置重排，删除旧 8 株与前一版补的 2 株。
const palmItem = SPEC?.environment?.planting?.items?.find((i) => i.id === "pl-palm");
const palmPositions = palmItem?.positions ?? [];
const gateGroup = "gate-training-forecourt";
const palmTemplate = data.plants.find((p) => p.id === "gate-reference-palm-0-1") || data.plants.find((p) => p.kind === "coconut");
data.plants = data.plants.filter((p) => !/^gate-reference-palm|^gate-palm-extra/.test(p.id));
const added = [];
if (palmTemplate && palmPositions.length) {
  palmPositions.forEach(([x, z], i) => {
    const p = clone(palmTemplate);
    p.id = `gate-palm-${i}`;
    p.name = "门区高干棕榈";
    p.kind = "coconut";
    p.displayKind = "coconut";
    p.position = [x, z];
    p.sourcePosition = [x, z];
    p.height = 16.4 + (i % 4) * 0.55;
    p.crownRadius = 3.15 + (i % 3) * 0.18;
    p.crownEnvelope = p.crownRadius * 1.25;
    p.source = "recon/gate/spec.json environment.planting.pl-palm（实拍/航拍）";
    p.dimensionStatus = "spec-v3-planting";
    p.palmProfile = {
      ...(p.palmProfile || {}),
      revision: "plant-palm-gate-v3",
      height: p.height,
      crownRadius: p.crownRadius,
      trunkRadius: (palmItem.trunkDiameter ?? 0.45) / 2,
      rootRadius: (palmItem.trunkDiameter ?? 0.45) / 2 + 0.1,
      crownBaseHeight: p.height - 1.95,
      minimumLeafHeight: p.height - 4.8,
      group: gateGroup,
      frondCount: 36,
      dimensionStatus: "spec-v3-planting",
    };
    data.plants.push(p);
    added.push(p.id);
  });
}

// 4) 记录区域元数据（不参与渲染，供后续构建/QA）
data.gateReconstruction = {
  revision: "gate-spec-v1-2026-12-13",
  gatePosition: [SPEC.gate.position.x, SPEC.gate.position.z],
  legacyGatePosition: [154.75, -62.5],
  removedLegacyNodes: ["gate", "gate-approach", "guard-booth", "entrance-inscription"],
  spec: "recon/gate/spec.json",
  notes: "旧规划图门位 z 偏南 15m；门洞中轴与 entrance 大道/棕榈/路灯对称轴一致。",
};

const result = encode(data);
fs.writeFileSync(OUT, result.text ?? result);
const decodedBack = decode(fs.readFileSync(OUT, "utf8")).data;
console.log("patched plants +", added.length, "total", data.plants.length, "displayKind normalized", normalizedPlants.length);
console.log("spot", spot && spot.position, "walk", spot && spot.walk);
console.log("out", OUT, "bytes", fs.statSync(OUT).size);
console.log("roundtrip plants", decodedBack.plants.length, "gate spot", decodedBack.spots.find((s) => s.id === "gate")?.position);
