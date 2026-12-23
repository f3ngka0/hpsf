// tools/scene/regions/east-corridor.mjs
// 学校大门到「珠乡园丁的摇篮」整段路环境 1:1 重构：
//   - 地面混凝土分格、黄中线、实训大楼前黄色停车位、南侧压花红砖人行道+花岗岩路缘石
//   - L 形红琉璃瓦翘角黑板报长廊 + 南侧老建筑群 + 北侧老灰楼/老瓦房
//   - 双面题字墙（东：珠乡园丁的摇篮/柳斌题；西：发展体育运动 增强人民体质/毛泽东）+ 弧形草坪与三层花带 + 椭圆圆管操场围栏
//   - 10 株独一无二大王椰子（粗灰环纹干 + 绿色光滑叶鞘颈 + 多层羽状拱叶）+ 6 个石鼓凳 + 4 个低矮圆形瓷砖花池
//   - 1 株转角苏铁 + 1 个不锈钢双柱垃圾桶 + 3 盏九球莲花庭院灯 + 13 株独一无二分叉阔叶乔木与圆锥常绿树

import path from "node:path";
import { fileURLToPath } from "node:url";
import { G, material, addPart, group, THREE } from "../lib/glb.mjs";
import { organicFoliageGeo as smoothOrganicFoliageGeo, makeLeafCardCluster, getFloraCardMats, photoPalmTrunk } from "../lib/flora.mjs";
import { addTextPlane } from "../lib/details.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);

export const REGION = {
  id: "east-corridor",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  // 移除全部旧错误体块（位置偏差 9~15m，旧北围墙位于实训楼与老灰楼之间）
  removeNodes: ["gate", "guard-booth", "gate-approach", "entrance-inscription", "training", "north-boundary-wall"],
  legacyEdits: [],
  // 精准按世界盒裁剪本走廊内的旧路、旧树、旧围栏与旧黑板报错位北段，避免穿模与重影
  legacyClips: [
    // 操场东缘护栏（完整覆盖东弧段 z∈[-128,-56]，避免新旧双层护栏重叠）
    { node: "sports-surfaces", materials: ["sport-rail", "white"], box: [70.0, 96.0, -128.0, -56.0, -0.5, 4.0] },
    // 旧黑板报长廊错位的北段（z∈[-76,-42]），保留南段与南椰道衔接
    { node: "bulletin-gallery", box: [101.0, 154.0, -76.0, -42.0, -0.5, 6.0] },
    // 走廊内的旧混凝土路/黄线/路缘/红砖/树池/绿篱
    { node: "entrance", box: [91.5, 175.0, -149.0, -64.0, -0.5, 4.0] },
    { node: "bulletin-lane", box: [135.0, 165.0, -149.0, -70.0, -0.5, 4.0] },
    { node: "raised-curbs", box: [91.5, 165.0, -149.0, -64.0, -0.5, 4.0] },
    { node: "raised-walkways", box: [91.5, 165.0, -149.0, -64.0, -0.5, 4.0] },
    { node: "ground-audit-details", box: [91.5, 165.0, -149.0, -64.0, -0.5, 4.0] },
    { node: "tree-pits", box: [91.5, 165.0, -149.0, -64.0, -0.5, 4.0] },
    { node: "natural-root-beds", box: [91.5, 165.0, -149.0, -64.0, -0.5, 4.0] },
    { node: "graded-planting-ground", box: [91.5, 165.0, -149.0, -64.0, -0.5, 4.0] },
    { node: "landscape-details", box: [91.5, 165.0, -149.0, -64.0, -0.5, 4.0] },
    // 清除走廊内所有旧的烘焙假树/细杆棕榈（保留 z>-60 南侧椰道及操场西侧）
    { node: "planting", box: [85.0, 168.0, -149.0, -60.5, -1.0, 30.0] },
  ],
};

// 确定性伪随机数，保证每株植物独一无二且可复现
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeMaterials(ctx) {
  // 晴天肉眼自然色调：明亮清朗、柔和低饱和，与校园其余区域氛围融为一体
  return {
    groundConcrete: material(ctx, "ground-corridor-concrete", {
      map: COR("concrete_slab.jpg"), normalMap: COR("concrete_slab_normal.jpg"), normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"), color: "#e6e4de", roughness: 1.0, wrap: "REPEAT",
    }),
    groundBrick: material(ctx, "ground-corridor-redbrick", {
      map: COR("red_brick_paver.jpg"), normalMap: COR("red_brick_paver_normal.jpg"), normalScale: 0.80,
      roughnessMap: COR("red_brick_paver_roughness.jpg"), color: "#cca9a2", roughness: 1.0, wrap: "REPEAT",
    }),
    groundGrass: material(ctx, "ground-corridor-grass", {
      color: "#7e9a62", roughness: 0.96,
    }),
    groundCurb: material(ctx, "ground-corridor-curb", {
      map: COR("road_curb_stone.jpg"), normalMap: COR("road_curb_stone_normal.jpg"), normalScale: 0.75,
      color: "#e2e2dc", roughness: 0.88, wrap: "REPEAT",
    }),
    lineYellow: material(ctx, "ground-corridor-yline", {
      color: "#b6a169", roughness: 0.86,
    }),
    grateDark: material(ctx, "ground-corridor-grate", {
      color: "#6c7074", roughness: 0.74,
    }),
    // 题字墙材质：温和暖棕石框，不发暗红发黑
    monEast: material(ctx, "ec-mon-east", {
      map: COR("monument_east_zhu.png"), color: "#ffffff", roughness: 0.48, emissive: "#32312e", wrap: "CLAMP_TO_EDGE",
    }),
    monWest: material(ctx, "ec-mon-west", {
      map: COR("monument_west_mao.png"), color: "#ffffff", roughness: 0.56, emissive: "#2e2a24", wrap: "CLAMP_TO_EDGE",
    }),
    monFrame: material(ctx, "ec-mon-frame", { color: "#806b60", roughness: 0.56 }),
    monPlinth: material(ctx, "ec-mon-plinth", { color: "#ada49a", roughness: 0.78 }),
    railMetal: material(ctx, "ec-track-rail", { color: "#c4c4be", roughness: 0.48, metalness: 0.28 }),
    // 红琉璃瓦黑板报长廊 & 老建筑群（晒旧温润砖红瓦 + 清爽浅灰白建筑）
    whiteTile: material(ctx, "ec-white-tile", {
      map: COR("gate_white_tile.png"), color: "#f6f7f4", roughness: 0.56, emissive: "#2c2d2a", wrap: "REPEAT",
    }),
    redRoof: material(ctx, "ec-red-glazed-tile", {
      map: COR("red_glazed_tile.png"), color: "#ecd6d2", roughness: 0.46, metalness: 0.05, wrap: "REPEAT",
    }),
    redRidge: material(ctx, "ec-red-ridge", { color: "#a8645e", roughness: 0.46, metalness: 0.05 }),
    oldPlaster: material(ctx, "ec-old-plaster", {
      map: COR("old_grey_plaster.png"), color: "#e4e3dd", roughness: 0.88, wrap: "REPEAT",
    }),
    roofDark: material(ctx, "ec-roof-dark", {
      map: COR("roof_concrete_dark.png"), color: "#c4c4be", roughness: 0.92, wrap: "REPEAT",
    }),
    oldTileRoof: material(ctx, "ec-old-tile-roof", { color: "#8e7b70", roughness: 0.88 }),
    poster1: material(ctx, "ec-bulletin-p1", { map: COR("bulletin_poster_1.png"), roughness: 0.60, wrap: "CLAMP_TO_EDGE" }),
    chalk1: material(ctx, "ec-bulletin-c1", { map: COR("bulletin_chalk_1.png"), roughness: 0.74, wrap: "CLAMP_TO_EDGE" }),
    darkWin: material(ctx, "ec-dark-win", { color: "#5c6c70", roughness: 0.34, metalness: 0.14 }),
    woodFrame: material(ctx, "ec-wood-frame", { color: "#887260", roughness: 0.72 }),
    // 花池 / 石鼓凳 / 垃圾桶 / 九球路灯
    planterTile: material(ctx, "ec-planter-maroon", { color: "#733e39", roughness: 0.66 }),
    planterRim: material(ctx, "ec-planter-rim", { color: "#6a96af", roughness: 0.58 }),
    stoneStool: material(ctx, "ec-stone-stool", { color: "#695749", roughness: 0.84 }),
    steel: material(ctx, "ec-steel", { color: "#c8cdd2", roughness: 0.28, metalness: 0.65 }),
    lampPole: material(ctx, "ec-lamp-pole", { color: "#a29f94", roughness: 0.42, metalness: 0.42 }),
    lampNeck: material(ctx, "ec-lamp-neck", { color: "#cfc29a", roughness: 0.46, emissive: "#524a30", emissiveStrength: 0.25 }),
    lampCup: material(ctx, "ec-lamp-cup", { color: "#cfbe88", roughness: 0.44, metalness: 0.28 }),
    lampGlobe: material(ctx, "ec-lamp-globe", { color: "#faf6e8", roughness: 0.30, emissive: "#ece4c8", emissiveStrength: 0.38 }),
    // 植物专用材质：日光下自然通透的亚热带低饱和绿（不再暗沉浓重）
    palmBark: material(ctx, "palm-royal-bark", {
      map: COR("../photo-tex/palm_bark.jpg"), color: "#e0e1d8", roughness: 0.86, wrap: "REPEAT",
    }),
    palmCrownshaft: material(ctx, "palm-sheath-green", { color: "#72945c", roughness: 0.62 }),
    palmLeafLight: material(ctx, "palm-frond-light", { color: "#66834e", roughness: 0.80, doubleSided: true }),
    palmLeafMid: material(ctx, "palm-frond-mid", { color: "#456737", roughness: 0.82, doubleSided: true }),
    palmLeafDark: material(ctx, "palm-frond-dark", { color: "#294a32", roughness: 0.84, doubleSided: true }),
    treeBarkDark: material(ctx, "tree-bark-dark", { color: "#746a5e", roughness: 0.92 }),
    treeBarkGrey: material(ctx, "tree-bark-grey", { color: "#868076", roughness: 0.90 }),
    canopyLight: material(ctx, "canopy-leaf-light", { color: "#8aa86c", roughness: 0.85 }),
    canopyMid: material(ctx, "canopy-leaf-mid", { color: "#6f8f56", roughness: 0.86 }),
    canopyDark: material(ctx, "canopy-leaf-dark", { color: "#587646", roughness: 0.88 }),
    canopyConifer: material(ctx, "canopy-pine-dark", { color: "#547248", roughness: 0.86 }),
    hedgeBright: material(ctx, "hedge-dwarf-green", { color: "#8aa866", roughness: 0.86 }),
    flowerRed: material(ctx, "flower-bed-red", { color: "#c26c64", roughness: 0.70 }),
    crotonBronze: material(ctx, "leaf-croton-bronze", { color: "#613c35", roughness: 0.80 }),
    cycadBark: material(ctx, "cycad-trunk-dark", { color: "#7c7062", roughness: 0.92 }),
    cycadLeaf: material(ctx, "cycad-frond-green", { color: "#5c844c", roughness: 0.76, doubleSided: true }),
    soil: material(ctx, "soil-corridor", { color: "#7a6a58", roughness: 0.96 }),
  };
}

export function build(doc, ctx, parent) {
  const M = makeMaterials(ctx);
  buildPavingAndMarkings(ctx, group(ctx, "corridor-paving", parent), M);
  buildSouthGalleryAndNeighbors(ctx, group(ctx, "south-gallery-neighbors", parent), M);
  buildNorthOldBuildings(ctx, group(ctx, "north-old-buildings", parent), M);
  buildMonumentWallAndTrackEdge(ctx, group(ctx, "monument-and-track", parent), M);
  buildUniquePlantsAndFurniture(ctx, group(ctx, "corridor-plants-lamps", parent), M);
}

/* ==================== 1. 混凝土地面、黄中线、停车位、南侧压花红砖人行道 ==================== */
function buildPavingAndMarkings(ctx, parent, M) {
  const y0 = 0.06;

  // 1) 主入口广场与大道混凝土面（x ∈ [93.2, 154.5], z ∈ [-99.0, -73.6]）
  addPart(ctx, parent, "plaza-main-conc", G.box(61.3, 0.08, 25.4, {
    x: 123.85, y: 0.02, z: -86.3, uvScale: 10.2, uvScaleV: 4.2,
  }), M.groundConcrete);

  // 2) 实训大楼西侧校道混凝土面（x ∈ [90.0, 109.5], z ∈ [-146.3, -99.0]）
  addPart(ctx, parent, "west-road-conc", G.box(19.5, 0.08, 47.3, {
    x: 99.75, y: 0.02, z: -122.65, uvScale: 3.2, uvScaleV: 8.4,
  }), M.groundConcrete);
  // 实训大楼北侧连接地面（x ∈ [90.0, 137.0], z ∈ [-151.3, -146.3]）
  addPart(ctx, parent, "north-road-conc", G.box(47.0, 0.08, 5.0, {
    x: 113.5, y: 0.02, z: -148.8, uvScale: 8.0, uvScaleV: 1.0,
  }), M.groundConcrete);
  // 南侧椰道衔接混凝土面（x ∈ [93.2, 103.5], z ∈ [-73.6, -52.0]）
  addPart(ctx, parent, "south-link-conc", G.box(10.3, 0.08, 21.6, {
    x: 98.35, y: 0.02, z: -62.8, uvScale: 1.8, uvScaleV: 3.6,
  }), M.groundConcrete);

  // 西侧校道横向混凝土排水篦子（实训大楼高层俯拍明显可见）
  addPart(ctx, parent, "west-road-drain", G.box(14.5, 0.015, 0.38, {
    x: 101.8, y: 0.113, z: -136.5,
  }), M.grateDark);

  // 3) 入口大道中央单条黄色实线（z = -77.5，从校门 x=154.2 笔直通往摇篮广场 x=104.0）
  addPart(ctx, parent, "center-yellow-line", G.box(50.2, 0.010, 0.15, {
    x: 129.1, y: y0 + 0.006, z: -77.5,
  }), M.lineYellow);

  // DJI_0458_f2 的窄车位止于门厅两侧，中间没有贯穿台阶的横线。
  for (const [i, x] of [110.4,111.54,112.68,113.82,114.96,116.1,117.24,
    128.3,129.42,130.54,131.66,132.78,133.9,135.02].entries()) {
    addPart(ctx,parent,"park-slot-"+i,G.box(0.055,0.006,4.42,{x,y:y0+0.004,z:-86.46}),M.lineYellow);
  }

  // 校门[5] 转角的两段折线与路缘共用边界，整块铺装使用连续的米制 UV。
  const edge = [[101.44,-52],[101.44,-71.90],[102.16,-73.04],[103.40,-73.75],[145,-73.75]];
  const polygon = points => new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,z)));
  const pavement = G.prism(polygon([...edge,[145,-70.4],[103.4,-70.4],[103.4,-52]]),0.14);
  const {position,uv} = pavement.attributes;
  for (let i=0;i<position.count;i++) {
    uv.setXY(i,(position.getX(i)-101)/1.8,(position.getZ(i)+74)/1.8);
  }
  addPart(ctx,parent,"sidewalk-red",pavement,M.groundBrick);
  const outer = [[145,-73.93],[103.35,-73.93],[102.03,-73.18],[101.26,-71.95],[101.26,-52]];
  addPart(ctx,parent,"sidewalk-curb",G.prism(polygon([...edge,...outer]),0.16),M.groundCurb);
}

/* ============= 2. L 形红琉璃瓦翘角黑板报长廊 + 南侧相邻多层老建筑群 ============= */
function buildSouthGalleryAndNeighbors(ctx, parent, M) {
  const y0 = 0.06;

  // A) 东西向主段黑板报长廊（朝北面向入口大道：z = -70.4, x ∈ [103.4, 144.8], 高 3.2m）
  const gx0 = 103.4, gx1 = 144.8, gLen = gx1 - gx0, gCX = (gx0 + gx1) / 2;
  const gZ = -70.4;
  // 白条瓷砖底座与墙身
  addPart(ctx, parent, "gal-n-plinth", G.box(gLen + 0.1, 0.45, 0.55, { x: gCX, y: y0 + 0.22, z: gZ + 0.25 }), M.groundCurb);
  addPart(ctx, parent, "gal-n-wall", G.box(gLen, 2.75, 0.48, {
    x: gCX, y: y0 + 0.45 + 1.375, z: gZ + 0.24, uvScale: gLen / 1.6, uvScaleV: 1.7,
  }), M.whiteTile);

  // 7 格实拍玻璃/黑板报橱窗（朝北 z-）
  const nBays = 7;
  const baySpan = (gLen - 2.6) / nBays;
  for (let i = 0; i < nBays; i++) {
    const bx = gx0 + 1.3 + (i + 0.5) * baySpan;
    const bw = baySpan - 0.55;
    addPart(ctx, parent, `gal-n-frame-${i}`, G.box(bw + 0.16, 1.68, 0.12, { x: bx, y: y0 + 1.72, z: gZ - 0.02 }), M.woodFrame);
    addTextPlane(ctx, parent, `gal-n-art-${i}`, {
      x: bx, y: y0 + 1.72, z: gZ - 0.09, w: bw, h: 1.52, facing: "z-", mat: i % 2 === 0 ? M.poster1 : M.chalk1, offset: 0.01,
    });
  }

  // 红琉璃筒瓦挑檐坡顶（沿北侧出挑 1.15m，斜度 28°）
  addPart(ctx, parent, "gal-n-eave-white", G.box(gLen + 1.6, 0.14, 1.45, {
    x: gCX - 0.1, y: y0 + 3.12, z: gZ - 0.35,
  }), M.whiteTile);
  addPart(ctx, parent, "gal-n-roof", G.box(gLen + 1.8, 0.16, 1.85, {
    x: gCX - 0.1, y: y0 + 3.55, z: gZ - 0.15, rotX: -0.42, uvScale: gLen / 1.4, uvScaleV: 1.3,
  }), M.redRoof);

  // B) 南向转角延伸段黑板报长廊（朝西面向南侧椰道：x = 103.4, z ∈ [-70.4, -52.0]）
  const sz0 = -70.4, sz1 = -52.0, sLen = sz1 - sz0, sCZ = (sz0 + sz1) / 2;
  addPart(ctx, parent, "gal-w-plinth", G.box(0.55, 0.45, sLen, { x: gx0 + 0.25, y: y0 + 0.22, z: sCZ }), M.groundCurb);
  addPart(ctx, parent, "gal-w-wall", G.box(0.48, 2.75, sLen, {
    x: gx0 + 0.24, y: y0 + 0.45 + 1.375, z: sCZ, uvScale: sLen / 1.6, uvScaleV: 1.7,
  }), M.whiteTile);
  for (let i = 0; i < 4; i++) {
    const bz = sz0 + 1.4 + (i + 0.5) * ((sLen - 2.4) / 4);
    addPart(ctx, parent, `gal-w-frame-${i}`, G.box(0.12, 1.68, 3.3, { x: gx0 - 0.02, y: y0 + 1.72, z: bz }), M.woodFrame);
    addTextPlane(ctx, parent, `gal-w-art-${i}`, {
      x: gx0 - 0.09, y: y0 + 1.72, z: bz, w: 3.12, h: 1.52, facing: "x-", mat: M.chalk1, offset: 0.01,
    });
  }
  addPart(ctx, parent, "gal-w-eave-white", G.box(1.45, 0.14, sLen + 1.2, {
    x: gx0 - 0.35, y: y0 + 3.12, z: sCZ - 0.1,
  }), M.whiteTile);
  addPart(ctx, parent, "gal-w-roof", G.box(1.85, 0.16, sLen + 1.4, {
    x: gx0 - 0.15, y: y0 + 3.55, z: sCZ - 0.1, rotZ: 0.42, uvScale: 1.3, uvScaleV: sLen / 1.4,
  }), M.redRoof);

  // 校门[3] 低角度能看见筒瓦端头和挑檐。每一坡合批，转角沿斜脊收口。
  const tiles = [];
  for (const west of [false,true]) {
    const length = west ? sLen : gLen;
    for (let d=-0.8; d<length; d+=0.205) {
      const u = Math.min(0.55,d);
      const ends = [-1.03,u].map(t=>[
        gx0+(west?t:d),y0+3.63+(t+0.15)*Math.tan(0.42),gZ+(west?d:t),
      ]);
      tiles.push(G.tube(ends,0.076,{tubularSegments:1,radialSegments:8}));
      const [x,y,z] = ends[0];
      tiles.push(G.cylinder(0.079,0.079,0.04,{base:false,radialSegments:10,
        rotX:west?0:Math.PI/2-0.42,rotZ:west?0.42-Math.PI/2:0,x,y,z}));
    }
  }
  addPart(ctx,parent,"gallery-tile-ribs",mergeGeos(tiles),M.redRidge);

  // C) 西北转角标志性红琉璃瓦上翘角脊（「翘角」校门[3] 近景特写！）
  const cX = gx0 - 0.95, cZ = gZ - 0.95;
  addPart(ctx, parent, "gal-corner-hip", G.tube([
    [gx0 + 0.45, y0 + 4.08, gZ + 0.45],
    [gx0 - 0.35, y0 + 3.65, gZ - 0.35],
    [cX, y0 + 3.45, cZ],
    [cX - 0.28, y0 + 3.72, cZ - 0.28],
    [cX - 0.36, y0 + 4.18, cZ - 0.36],
  ], 0.09, { tubularSegments: 16, radialSegments: 8 }), M.redRidge);
  addPart(ctx, parent, "gal-corner-ornament", G.box(0.32, 0.44, 0.32, {
    x: gx0 - 0.1, y: y0 + 3.92, z: gZ - 0.1, rotY: Math.PI / 4,
  }), M.redRidge);

  // D) 黑板报长廊后方紧贴的南侧老建筑群（校门[3][4][5][7] / DJI_0458_f2 / DJI_0451.JPG）
  // 1) 转角白瓷砖 4 层楼（x ∈ [103.9, 114.2], z ∈ [-69.9, -59.0], h = 14.2m，北退让位南椰道）
  addPart(ctx, parent, "south-bldg-w", G.box(10.3, 14.2, 10.9, {
    x: 109.05, y: 7.1, z: -64.45, uvScale: 5.5, uvScaleV: 8.5,
  }), M.whiteTile);
  addPart(ctx, parent, "south-bldg-w-roof", G.box(9.6, 0.16, 10.2, { x: 109.05, y: 14.25, z: -64.45 }), M.roofDark);
  addPart(ctx, parent, "south-bldg-w-tank", G.cylinder(0.65, 0.65, 1.7, { x: 108.0, y: 14.3, z: -64.5 }), M.steel);
  // 白瓷砖楼朝北与朝西的带铁栅方窗（校门[3] 清晰可见）
  for (const [fi, fy] of [5.8, 9.2, 12.2].entries()) {
    for (const [ci, wx] of [106.5, 110.5].entries()) {
      addPart(ctx, parent, `sbw-win-n-${fi}-${ci}`, G.box(1.3, 1.5, 0.10, { x: wx, y: fy, z: -69.92 }), M.darkWin);
    }
    for (const [ci, wz] of [-67.2, -64.0, -60.8].entries()) {
      addPart(ctx, parent, `sbw-win-w-${fi}-${ci}`, G.box(0.10, 1.5, 1.3, { x: 103.88, y: fy, z: wz }), M.darkWin);
    }
  }

  const grilles = [];
  for (const x of [106.5,110.5]) {
    for (const y of [5.8,9.2,12.2]) {
      for (let k=-4;k<=4;k++) grilles.push(G.box(0.022,1.55,0.03,{x:x+k*0.15,y,z:-70.01}));
      for (const dy of [-0.6,0,0.6]) grilles.push(G.box(1.32,0.03,0.035,{x,y:y+dy,z:-70.015}));
    }
  }
  addPart(ctx,parent,"gallery-window-bars",mergeGeos(grilles),M.grateDark);

  // 2) 中段风化灰泥 4 层老楼（x ∈ [114.2, 134.5], z ∈ [-69.9, -56.5], h = 14.4m，带拱顶窗与方窗）
  addPart(ctx, parent, "south-bldg-m", G.box(20.3, 14.4, 13.4, {
    x: 124.35, y: 7.2, z: -63.2, uvScale: 6.0, uvScaleV: 4.5,
  }), M.oldPlaster);
  addPart(ctx, parent, "south-bldg-m-roof", G.box(19.6, 0.16, 12.6, { x: 124.35, y: 14.45, z: -63.2 }), M.roofDark);
  for (const [fi, fy] of [5.6, 9.0, 12.0].entries()) {
    for (let ci = 0; ci < 5; ci++) {
      const wx = 116.5 + ci * 3.8;
      addPart(ctx, parent, `sbm-win-${fi}-${ci}`, G.box(1.25, 1.65, 0.10, { x: wx, y: fy, z: -69.92 }), M.darkWin);
      addPart(ctx, parent, `sbm-hood-${fi}-${ci}`, G.box(1.45, 0.14, 0.35, { x: wx, y: fy + 0.90, z: -70.05 }), M.groundCurb);
    }
  }

  // 3) 东段老灰瓦坡顶平房（紧贴门卫岗亭南侧，x ∈ [134.5, 145.0], z ∈ [-69.8, -58.5], DJI_0458_f2 俯视）
  addPart(ctx, parent, "south-bldg-e", G.box(10.5, 6.2, 11.3, {
    x: 139.75, y: 3.1, z: -64.15, uvScale: 3.5, uvScaleV: 2.2,
  }), M.oldPlaster);
  addPart(ctx, parent, "south-bldg-e-roof", G.box(10.8, 0.22, 11.8, {
    x: 139.75, y: 6.45, z: -64.15, rotX: 0.12,
  }), M.roofDark);
}

/* ==================== 3. 北侧老灰楼 & 老瓦房（校门北塔与实训大楼之间） ==================== */
function buildNorthOldBuildings(ctx, parent, M) {
  // 1) 标志性风化老灰楼（4层半，x ∈ [137.4, 144.8], z ∈ [-98.2, -87.8], h = 15.0m，校门[4][5][7][8]）
  const gx0 = 137.4, gx1 = 144.8, gz0 = -98.2, gz1 = -87.8;
  const gw = gx1 - gx0, gd = gz1 - gz0, gcx = (gx0 + gx1) / 2, gcz = (gz0 + gz1) / 2;
  addPart(ctx, parent, "old-grey-body", G.box(gw, 15.0, gd, {
    x: gcx, y: 7.5, z: gcz, uvScale: 3.5, uvScaleV: 4.8,
  }), M.oldPlaster);
  addPart(ctx, parent, "old-grey-roof", G.box(gw - 0.5, 0.16, gd - 0.5, { x: gcx, y: 15.05, z: gcz }), M.roofDark);
  // 屋顶楼梯间 + 两个圆水箱（校门[7] 顶部清晰可见）
  addPart(ctx, parent, "old-grey-pent", G.box(2.6, 2.2, 3.2, { x: gcx + 0.6, y: 16.1, z: gcz + 1.5 }), M.oldPlaster);
  addPart(ctx, parent, "old-grey-tank1", G.cylinder(0.65, 0.65, 1.5, { x: gcx - 1.2, y: 15.1, z: gcz - 2.0 }), M.steel);
  addPart(ctx, parent, "old-grey-tank2", G.box(1.5, 1.3, 1.5, { x: gcx + 1.4, y: 15.7, z: gcz - 2.8 }), M.darkWin);

  // 老灰楼西立面（面向广场/实训大楼，带小挑檐的 4 层复古小木窗，校门[4][7]）
  for (const [fi, fy] of [4.2, 7.2, 10.2, 13.0].entries()) {
    for (const [ci, wz] of [-96.2, -93.4, -90.6, -88.8].entries()) {
      addPart(ctx, parent, `og-win-w-${fi}-${ci}`, G.box(0.10, 1.05, 0.85, { x: gx0 - 0.03, y: fy, z: wz }), M.woodFrame);
      addPart(ctx, parent, `og-hood-w-${fi}-${ci}`, G.box(0.32, 0.12, 1.05, { x: gx0 - 0.14, y: fy + 0.60, z: wz }), M.groundCurb);
    }
  }
  // 校门[7] 交错的小窗、横向通风口与挑檐。
  const oldFrames = [], oldGlass = [];
  for (const y of [4.2,7.2,10.2,13.0]) {
    for (const z of [-96.2,-93.4,-90.6,-88.8]) {
      oldGlass.push(G.box(0.02,0.88,0.70,{x:gx0-0.09,y,z}));
      oldFrames.push(G.box(0.04,0.88,0.032,{x:gx0-0.11,y,z}));
      oldFrames.push(G.box(0.04,0.04,0.70,{x:gx0-0.11,y:y+0.13,z}));
    }
    for (const z of [-94.85,-92.0]) {
      oldGlass.push(G.box(0.04,0.36,0.82,{x:gx0-0.02,y:y-0.5,z}));
      oldFrames.push(G.box(0.34,0.08,1.02,{x:gx0-0.16,y:y-0.27,z}));
    }
  }
  addPart(ctx,parent,"old-grey-bars",mergeGeos(oldFrames),M.woodFrame);
  addPart(ctx,parent,"old-grey-glass",mergeGeos(oldGlass),M.darkWin);

  // 老灰楼南立面（面向入口大道，小挑檐木窗）
  for (const [fi, fy] of [4.2, 7.2, 10.2, 13.0].entries()) {
    for (const [ci, wx] of [139.2, 142.4].entries()) {
      addPart(ctx, parent, `og-win-s-${fi}-${ci}`, G.box(0.85, 1.05, 0.10, { x: wx, y: fy, z: gz1 + 0.03 }), M.woodFrame);
      addPart(ctx, parent, `og-hood-s-${fi}-${ci}`, G.box(1.05, 0.12, 0.32, { x: wx, y: fy + 0.60, z: gz1 + 0.14 }), M.groundCurb);
    }
  }

  // 2) 老灰楼北侧的单层老瓦房（实训大楼[19] 警务亭背后清晰可见）
  addPart(ctx, parent, "old-tile-house", G.box(6.2, 4.2, 6.8, {
    x: 141.0, y: 2.1, z: -102.2, uvScale: 2.4, uvScaleV: 1.6,
  }), M.oldPlaster);
  addPart(ctx, parent, "old-tile-roof-w", G.box(3.8, 0.18, 7.2, {
    x: 139.4, y: 4.7, z: -102.2, rotZ: 0.34,
  }), M.oldTileRoof);
  addPart(ctx, parent, "old-tile-roof-e", G.box(3.8, 0.18, 7.2, {
    x: 142.6, y: 4.7, z: -102.2, rotZ: -0.34,
  }), M.oldTileRoof);

  // 3) 老灰楼前白矮院墙与花池台
  addPart(ctx, parent, "old-grey-front-wall", G.box(7.8, 2.2, 0.28, {
    x: 140.3, y: 1.1, z: -87.7, uvScale: 3.5, uvScaleV: 1.2,
  }), M.whiteTile);
  addPart(ctx, parent, "old-grey-planter", G.box(7.6, 0.38, 1.4, {
    x: 140.3, y: 0.24, z: -86.9,
  }), M.groundCurb);
}

/* ============= 4. 双面题字墙（「珠乡园丁的摇篮」/「发展体育运动」）+ 操场东缘弧形草坪与护栏 ============= */
function buildMonumentWallAndTrackEdge(ctx, parent, M) {
  const y0 = 0.06;
  // 中心位于 (93.0, -78.2)：紧邻跑道外缘(maxX=92.00) 东侧 0.65m，与校门中轴(z=-77.5)几乎完全正对！
  const mx = 93.0, mz = -77.75;
  const mLen = 11.5, mThick = 0.65, mPanelH = 2.85, mPlinthH = 0.48, mBorder = 0.40;
  const totalH = mPlinthH + mPanelH + mBorder; // 3.73m

  // 1) 灰色花岗岩底座 + 暗红石条带
  addPart(ctx, parent, "mon-plinth", G.box(mThick + 0.14, mPlinthH, mLen + 0.14, {
    x: mx, y: y0 + mPlinthH / 2, z: mz,
  }), M.monPlinth);
  // 2) 深棕红花岗岩边框本体（包含顶边、南北两侧厚边及背底）
  addPart(ctx, parent, "mon-frame-body", G.box(mThick, mPanelH + mBorder, mLen, {
    x: mx, y: y0 + mPlinthH + (mPanelH + mBorder) / 2, z: mz,
  }), M.monFrame);

  // 3) 东立面（朝校门）：1:1 实拍校平「珠乡园丁的摇篮 / 柳斌题」大理石浮雕贴面
  const innerW = mLen - mBorder * 2; // 10.7m
  const innerH = mPanelH - 0.08; // 2.77m
  const innerY = y0 + mPlinthH + mPanelH / 2;
  addTextPlane(ctx, parent, "mon-face-east-zhu", {
    x: mx + mThick / 2, y: innerY, z: mz, w: innerW, h: innerH, facing: "x+", mat: M.monEast, offset: 0.025,
  });

  // 4) 西立面（朝操场）：1:1 洁净「发展体育运动 增强人民体质 — 毛泽东」毛体红字石碑面
  addTextPlane(ctx, parent, "mon-face-west-mao", {
    x: mx - mThick / 2, y: innerY, z: mz, w: innerW, h: innerH, facing: "x-", mat: M.monWest, offset: 0.025,
  });

  // 5) 题字墙东侧弧形草坪带 + 花岗岩路缘石（DJI_0440_f2/f3 / 校门[6]）
  addPart(ctx, parent, "mon-grass-strip", G.box(3.4, 0.12, 20.5, {
    x: 93.8, y: 0.06, z: mz,
  }), M.groundGrass);
  addPart(ctx, parent, "mon-grass-curb", G.box(0.24, 0.16, 20.6, {
    x: 95.55, y: 0.08, z: mz,
  }), M.groundCurb);

  // 6) 墙脚三层立体自然花带（连续有机起伏灌木+鲜红花簇+暗红棕朱蕉，告别圆珠排列感）
  const hedgeLeaves = [];
  const monBeds = [
    { name: "mon-hedge", x: mx + 1.49, y: y0 + 0.19, r: 0.25, sy: 0.68, mat: M.hedgeBright, seed: 11 },
    { name: "mon-redflw", x: mx + 1.07, y: y0 + 0.30, r: 0.29, sy: 0.75, mat: M.canopyConifer, seed: 29 },
    { name: "mon-croton", x: mx + 0.69, y: y0 + 0.46, r: 0.32, sy: 0.92, mat: M.crotonBronze, seed: 47 },
  ];
  for (const b of monBeds) {
    const geos = [];
    for (let i = 0; i < 24; i++) {
      const fz = mz - mLen / 2 + 0.35 + (i * (mLen - 0.7)) / 23;
      const jx = (((i * 37 + b.seed) % 13) - 6) * 0.014;
      const jr = 0.85 + (((i * 19 + b.seed) % 9) / 9) * 0.32;
      hedgeLeaves.push(makeLeafCardCluster(b.x+jx,b.y+0.11,fz,b.r,0.19,0.32,{
        cards:5,rng:makeRng(b.seed+i*7),cardScale:1.36,
      }));
      geos.push(organicFoliageGeo(b.r * jr, {
        x: b.x + jx, y: b.y, z: fz, scaleX: 0.95, scaleY: b.sy, scaleZ: 1.25, amp: 0.26, seed: b.seed + i * 7,
      }));
    }
    addPart(ctx, parent, b.name, mergeGeos(geos), b.mat);
  }

  addPart(ctx,parent,"mon-leaves",mergeGeos(hedgeLeaves),getFloraCardMats(ctx,"shrub").mid);

  // 与北侧钢管栏共用外道圆心和半径，按弧长等分，不让接头切入跑道。
  const radius=43.95, start=Math.asin(-38/radius), stop=Math.asin(35.7/radius);
  const onRail=i=>{
    const a=start+(stop-start)*i/31;
    return [48.5+radius*Math.cos(a),-84+radius*Math.sin(a)];
  };
  for (let rIdx=0;rIdx<31;rIdx++) {
    const [x1,z]=onRail(rIdx),[x2,zNext]=onRail(rIdx+1);
    const xm = (x1 + x2) / 2, zm = (z + zNext) / 2;
    const dx = x2 - x1, dz = zNext - z;
    const len = Math.hypot(dx, dz);
    const rotY = Math.atan2(dx, dz);
    // 立柱
    addPart(ctx, parent, `rail-post-${rIdx}`, G.cylinder(0.025, 0.025, 0.92, {
      radialSegments: 6, x: x1, y: y0, z,
    }), M.railMetal);
    // 尺寸参考和操场背面近照可见，椭圆单元之间留出短连接，内部是弯折的单根管。
    const point = (u,y) => [xm+u*Math.sin(rotY),y0+y,zm+u*Math.cos(rotY)];
    const half = len/2, end = half-0.29;
    const pipes = [
      G.tube([point(-half,0.34),point(half,0.34)],0.022,{tubularSegments:1,radialSegments:6}),
      G.tube([point(-half,0.9),point(-end-0.20,0.9)],0.022,{tubularSegments:1,radialSegments:6}),
      G.tube([point(end+0.20,0.9),point(half,0.9)],0.022,{tubularSegments:1,radialSegments:6}),
      G.tube([point(-0.54,1.10),point(-0.42,0.91),point(0.42,0.91),point(0.54,0.71)],
        0.018,{tubularSegments:6,radialSegments:6,tension:0}),
    ];
    const loop = [];
    for (const sign of [1,-1]) for (let k=0;k<=8;k++) {
      const a = Math.PI*k/8;
      loop.push(point(sign*(end+0.20*Math.sin(a)),0.90+sign*0.20*Math.cos(a)));
    }
    pipes.push(G.tube(loop,0.022,{closed:true,tubularSegments:54,radialSegments:6,tension:0}));
    addPart(ctx,parent,"rail-loop-"+rIdx,mergeGeos(pipes),M.railMetal);
  }
  const [x,z]=onRail(31);
  addPart(ctx,parent,"rail-end",G.cylinder(.025,.025,.92,{radialSegments:6,x,y:y0,z}),M.railMetal);
}

/* ============= 5. 独一无二植物、大王椰子、圆花池、石鼓凳、苏铁、垃圾桶与九球庭院灯 ============= */
function buildUniquePlantsAndFurniture(ctx, parent, M) {
  const y0 = 0.06;

  // A) 6 株南侧红砖人行道大王椰子 + 6 个雕花石鼓凳（校门[3][4][5][7] / DJI_0458_f2）
  // 从岗亭走向报栏转角。校门[5] 近端老株根盘外露，远端叶冠向车道倾斜。
  const southPalms = [
    // x, z, 高, 半径, 干顶偏移 x/z, 冠幅半径, 外层下垂量, 叶数, 方位角
    [137.45,-72.04,15.25,0.31,-0.31,-0.44,3.30,3.10,34,0.15],
    [131.84,-72.19,16.32,0.35, 0.23,-0.36,3.65,3.48,38,0.74],
    [125.60,-71.97,16.88,0.36,-0.15,-0.25,3.25,2.73,32,1.50],
    [119.12,-72.11,15.94,0.34, 0.21,-0.41,3.56,3.40,36,2.44],
    [112.38,-72.02,16.53,0.35,-0.18,-0.23,3.32,3.05,35,1.87],
    [105.83,-72.16,15.42,0.39, 0.34,-0.33,3.73,3.61,39,0.48],
  ];
  for (const [i, p] of southPalms.entries()) {
    const [x,z] = p;
    const tree = group(ctx, "palm-south-"+i, parent);
    addPart(ctx, tree, "earth", G.cylinder(0.62,0.67,0.026,{x,y:0.132,z,radialSegments:24}),M.soil);
    buildHeroRoyalPalm(ctx, tree, p, 0.15, 101*(i+1), M);
  }
  // 靠树侧放置石鼓，凳体收腰、上沿圆角，鼓身有竖向凹槽。
  for (const [i, x] of [136.54,130.97,124.71,118.13,111.51,104.89].entries()) {
    const drum = G.lathe([[0,0],[0.28,0],[0.29,0.065],[0.24,0.12],[0.262,0.28],
      [0.23,0.355],[0.28,0.39],[0.28,0.43],[0.25,0.46],[0,0.46]], {segments:48});
    const pos = drum.attributes.position;
    for (let k=0;k<pos.count;k++) {
      if (pos.getY(k)<0.1 || pos.getY(k)>0.36) continue;
      const f = 1 - 0.05 * Math.cos(12 * Math.atan2(pos.getX(k),pos.getZ(k)));
      pos.setXYZ(k,pos.getX(k)*f,pos.getY(k),pos.getZ(k)*f);
    }
    drum.computeVertexNormals();
    addPart(ctx, parent, "stone-drum-"+i, drum.translate(x,0.14,southPalms[i][1]+0.1), M.stoneStool);
  }

  // B) 4 株北侧广场大王椰子（两两成对：实训大楼前 2 株 + 老灰楼前 2 株），配低矮圆形红砖蓝边花池！
  // 两对之间是实训楼门厅正前方的空地。DJI_0458_f2 中最东花池在减速带西侧。
  const northPalms = [
    [110.8,-82.67,16.60,0.34,-0.35,0.15,3.14,3.10,34,0.42],
    [116.4,-82.57,17.22,0.32, 0.16,0.38,3.53,3.41,36,1.27],
    [133.2,-82.48,15.86,0.33,-0.16,0.08,3.41,2.61,37,2.18],
    [138.2,-82.59,16.74,0.36, 0.56,0.21,3.48,3.65,40,0.86],
  ];
  for (const [i,p] of northPalms.entries()) {
    const seed = (i+7)*101;
    buildCircularTiledPlanter(ctx, group(ctx, "planter-north-"+i, parent), p[0], p[1], y0, M, seed);
    buildHeroRoyalPalm(ctx, group(ctx, "palm-north-"+i, parent), p, y0+0.26, seed, M);
  }

  // C) 转角标志性大苏铁（紧靠红瓦翘角 (103.4, -71.2)，校门[3] 前景主角！）
  buildCycad(ctx, group(ctx, "corner-cycad", parent), 103.0, -71.85, 0.14, M);

  // D) 转角不锈钢双立柱翻斗垃圾桶（紧靠红砖人行道圆弧路缘 (104.5, -73.4)，校门[4][5] 前景！）
  buildStainlessTrashBin(ctx, group(ctx, "corner-trashbin", parent), 104.5, -73.32, 0.14, M);

  // E) 3 盏标志性九球莲花庭院灯（实训大楼[18] / 校门[4][5][7][8]：全部位于大道北侧 z≈-82.8..-83.2！）
  const lamps = [
    [118.65, -82.2],
    [131.1, -82.3],
    [140.4, -82.4],
  ];
  for (const [i, [lx, lz]] of lamps.entries()) {
    buildNineGlobeLamp(ctx, group(ctx, `lamp-nine-${i}`, parent), lx, lz, y0, M);
  }

  // F) 9 株独一无二的操场东缘及题字墙两侧高大阔叶乔木（DJI_0458_f3 / DJI_0451 / DJI_0318_f1 / 校门[6]）
  const broadleafTrees = [
    // 摇篮碑南北两大门神乔木（校门[6] & DJI_0440_f2）
    { x: 93.8, z: -86.2, h: 12.8, crownR: 4.2, airy: true, seed: 1111 }, // 北侧稍稀疏舒展树冠
    { x: 93.6, z: -70.8, h: 13.6, crownR: 4.5, airy: false, seed: 1222 }, // 南侧浓密高大树冠
    // 摇篮碑西南侧树群
    { x: 91.2, z: -65.2, h: 12.2, crownR: 4.0, airy: false, seed: 1333 },
    { x: 87.8, z: -60.6, h: 11.4, crownR: 3.8, airy: false, seed: 1444 },
    // 操场东缘弧线北段 5 株乔木（实训大楼西立面正对面，从南到北沿跑道弧排布，DJI_0458_f3 / 实训大楼[2]）
    { x: 93.4, z: -91.5, h: 10.6, crownR: 3.3, airy: true, seed: 1555 },
    { x: 92.6, z: -97.6, h: 11.4, crownR: 3.6, airy: true, seed: 1666 },
    { x: 91.5, z: -104.2, h: 12.4, crownR: 3.9, airy: false, seed: 1777 },
    { x: 89.8, z: -111.8, h: 13.8, crownR: 4.4, airy: false, seed: 1888 },
    { x: 87.5, z: -119.8, h: 13.0, crownR: 4.2, airy: false, seed: 1999 },
  ];
  for (const [i, t] of broadleafTrees.entries()) {
    buildUniqueBroadleafTree(ctx, group(ctx, `broadleaf-track-${i}`, parent), t, M);
  }
  // 摇篮碑南侧草坪上的两团自然灌木（DJI_0440_f3 / DJI_0318_f1）
  addPart(ctx, parent, "sw-grass-bush-0", organicFoliageGeo(1.08, { x: 95.0, y: 0.65, z: -68.2, scaleY: 0.78, amp: 0.20, seed: 501 }), M.canopyMid);
  addPart(ctx, parent, "sw-grass-bush-1", organicFoliageGeo(0.88, { x: 94.2, y: 0.54, z: -66.0, scaleY: 0.80, amp: 0.20, seed: 509 }), M.canopyLight);

  // G) 老灰楼前白墙下 2 株常绿乔木（校门[4][5][7][8]）
  // 校门[4][7] 正西看老楼时两株左右分开，树冠上宽下窄。
  buildCourtyardTree(ctx, group(ctx,"oldgrey-south",parent),136.03,-89.66,5.10,1.53,2101,M);
  buildCourtyardTree(ctx, group(ctx,"oldgrey-north",parent),136.19,-94.18,4.28,1.27,2202,M);

  // H) 校门外两侧街面行道树（DJI_0458_f1 / 校门[0]）
  buildUniqueBroadleafTree(ctx, group(ctx, "street-tree-s", parent), { x: 158.0, z: -61.5, h: 10.5, crownR: 3.8, airy: false, seed: 2303 }, M);
  buildUniqueBroadleafTree(ctx, group(ctx, "street-tree-n", parent), { x: 158.2, z: -93.5, h: 9.8, crownR: 3.5, airy: false, seed: 2404 }, M);
}

/* ========================= 植物与家具精细生成器 ========================= */

// 连续截面的树干，避免独立圆台接缝。老株根盘加宽，顶部沿二次曲线倾斜。
function buildHeroRoyalPalm(ctx, parent, profile, baseY, seed, M) {
  const [x,z,h,r,leanX,leanZ,span,drop,count,azimuth] = profile;
  const shaftH = 1.65, trunkH = h - shaftH - 1.6;
  const trunk=photoPalmTrunk({x,z,r,leanX,leanZ,baseY,trunkH,azimuth});
  addPart(ctx,parent,"trunk",trunk,M.palmBark);
  const topX = x+leanX, topZ = z+leanZ;
  addPart(ctx,parent,"crownshaft",G.cylinder(r*0.62,r*0.74,shaftH,{
    radialSegments:16,x:topX,y:baseY+trunkH,z:topZ,
  }),M.palmCrownshaft);
  buildFronds(ctx,parent,[topX,baseY+trunkH+shaftH-0.12,topZ],{
    span,drop,count,azimuth,seed,cycad:false,
  },[M.palmLeafLight,M.palmLeafMid,M.palmLeafDark]);
}

// 叶轴与成对的小羽片共用一条曲线。按螺旋角错开叶层，避免所有垂叶挤在同一侧。
function buildFronds(ctx,parent,origin,{span,drop,count,azimuth,seed,cycad},mats) {
  const rng = makeRng(seed);
  const buckets = mats.map(() => ({pos:[],idx:[]}));
  const pairs = cycad ? 32 : 23;
  const v = new THREE.Vector3(...origin);
  for (let i=0;i<count;i++) {
    const age = i/(count-1);
    const angle = azimuth + i*2.39996 + 0.22*rng();
    const out = new THREE.Vector3(Math.cos(angle),0,Math.sin(angle));
    const lateral = new THREE.Vector3(-out.z,0,out.x);
    const length = span*(0.45+0.55*Math.sin(2.2*age))*(0.91+0.17*rng());
    const arch = (cycad?0.86:2.48)*(1-0.89*age);
    const fall = drop*age**1.6*(0.83+0.3*rng());
    const bend = (rng()-0.5)*span*0.32;
    const bucket = buckets[Math.min(2,Math.floor((age*0.8+rng()*0.2)*3))];
    const {pos,idx} = bucket;
    const point = t => {
      const p = v.clone().addScaledVector(out,length*t).addScaledVector(lateral,bend*t*t);
      // 嫩叶从顶心抽出，老叶的叶柄沿树冠向下错开。
      p.y += arch*Math.sin(2.2*t)-fall*t*t + (0.1-age)*(cycad?0.22:0.54);
      return p;
    };
    function quad(a,b,c,d) {
      const k=pos.length/3;
      for (const p of [a,b,c,d]) pos.push(p.x,p.y,p.z);
      idx.push(k,k+1,k+2,k,k+2,k+3);
    }
    const side = (p,w) => p.clone().addScaledVector(lateral,w);
    const width = t => (cycad?0.012:0.035)*(1-0.86*t);
    let prev = point(0);
    for (let k=1;k<=pairs;k++) {
      const t = k/pairs, p = point(t), w = width(t), w0 = width(t-1/pairs);
      quad(side(prev,-w0),side(prev,w0),side(p,w),side(p,-w));
      if (k>1) for (const sign of [-1,1]) {
        const size = (cycad?0.235:0.83)*(0.4+0.64*Math.sin(t*Math.PI))*(0.84+0.26*rng());
        const tip = side(p,sign*size*(cycad?0.94:0.74)).addScaledVector(out,size*(cycad?0.23:0.62));
        tip.y -= size*(cycad?0.18:0.27+0.72*age+0.12*rng());
        const hw = (cycad?0.005:0.018);
        quad(prev,p,tip.clone().addScaledVector(out,hw),tip.clone().addScaledVector(out,-hw));
      }
      prev=p;
    }
  }
  for (const [i,{pos,idx}] of buckets.entries()) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    addPart(ctx,parent,"fronds-"+i,geo,mats[i]);
  }
}

/** 生成自然不规则有机树叶/灌木团块（复用 flora.mjs 焊接平滑树冠几何） */
function organicFoliageGeo(r, opts = {}) {
  return smoothOrganicFoliageGeo(r, { scaleY: 0.84, amp: 0.22, flatBottom: 0.68, ...opts });
}

/** 合并同材质 BufferGeometry，兼顾海量细碎叶簇与高帧率 */
function mergeGeos(list) {
  let totalV = 0, totalI = 0;
  for (const g of list) {
    totalV += g.attributes.position.count;
    totalI += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(totalV * 3);
  const nrm = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  const idx = new Uint32Array(totalI);
  let vo = 0, io = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos[(vo + i) * 3] = p.getX(i); pos[(vo + i) * 3 + 1] = p.getY(i); pos[(vo + i) * 3 + 2] = p.getZ(i);
      if (n) { nrm[(vo + i) * 3] = n.getX(i); nrm[(vo + i) * 3 + 1] = n.getY(i); nrm[(vo + i) * 3 + 2] = n.getZ(i); }
      if (u) { uv[(vo + i) * 2] = u.getX(i); uv[(vo + i) * 2 + 1] = u.getY(i); }
    }
    if (g.index) {
      const a = g.index.array;
      for (let k = 0; k < a.length; k++) idx[io++] = a[k] + vo;
    } else {
      for (let k = 0; k < p.count; k++) idx[io++] = vo + k;
    }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** 低矮圆形红砖蓝边大花池（实训大楼前 & 老灰楼前大王椰子标配，有机低灌木与红叶中心丛） */
function buildCircularTiledPlanter(ctx, parent, x, z, y0, M, seed) {
  const rng = makeRng(seed + 77);
  const r = 1.32, h = 0.27;
  addPart(ctx, parent, "wall", G.cylinder(r, r + 0.04, h, { radialSegments: 28, x, y: y0, z }), M.planterTile);
  addPart(ctx, parent, "rim", G.lathe([[r+0.07,0],[r+0.07,0.075],[r-0.13,0.075],[r-0.13,0]], { segments: 40, x, y: y0 + h, z }), M.planterRim);
  addPart(ctx, parent, "soil", G.cylinder(r - 0.08, r - 0.08, 0.04, { radialSegments: 24, x, y: y0 + h - 0.03, z }), M.soil);
  const bushA = [], bushB = [], centerR = [], leafTips = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rng() * 0.25;
    const dist = 0.85 + rng() * 0.14;
    const g = organicFoliageGeo(0.30 + rng() * 0.09, {
      x: x + Math.cos(a) * dist, y: y0 + h + 0.14, z: z + Math.sin(a) * dist, scaleY: 0.68, amp: 0.25, seed: seed + i * 11, detail: 1,
    });
    leafTips.push(makeLeafCardCluster(x+Math.cos(a)*dist,y0+h+0.23,z+Math.sin(a)*dist,
      0.32,0.19,0.32,{cards:7,rng,cardScale:1.35}));
    if (i % 3 === 0) bushA.push(g); else bushB.push(g);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng() * 0.3;
    centerR.push(organicFoliageGeo(0.24 + rng() * 0.06, {
      x: x + Math.cos(a) * 0.56, y: y0 + h + 0.24, z: z + Math.sin(a) * 0.56, scaleY: 0.92, amp: 0.28, seed: seed + 90 + i * 7, detail: 1,
    }));
  }
  addPart(ctx,parent,"leaf-tips",mergeGeos(leafTips),getFloraCardMats(ctx,"shrub").light);
  addPart(ctx, parent, "rim-bush-a", mergeGeos(bushA), M.hedgeBright);
  addPart(ctx, parent, "rim-bush-b", mergeGeos(bushB), M.canopyMid);
  addPart(ctx, parent, "center-red", mergeGeos(centerR), M.crotonBronze);
}

/** 标志性转角大苏铁（放射状深绿硬质羽叶，校门[3] 近景） */
export function buildCycad(ctx, parent, x, z, y0, M) {
  addPart(ctx, parent, "trunk", G.cylinder(0.22, 0.28, 0.95, { radialSegments: 10, x, y: y0, z }), M.cycadBark);
  const mature = material(ctx,"ec-cycad-deep",{color:"#344e24",doubleSided:true});
  const aged = material(ctx,"ec-cycad-aged",{color:"#87883d",doubleSided:true});
  buildFronds(ctx,parent,[x,y0+0.93,z],{
    span:1.27,drop:0.89,count:42,azimuth:0.58,seed:63,cycad:true,
  },[M.cycadLeaf,mature,aged]);
}

/** 不锈钢双立柱翻斗垃圾桶（校门[4][5] 实拍同款） */
function buildStainlessTrashBin(ctx, parent, x, z, y0, M) {
  addPart(ctx, parent, "post-n", G.cylinder(0.03, 0.03, 1.38, { radialSegments: 10, x, y: y0, z: z - 0.28 }), M.steel);
  addPart(ctx, parent, "post-s", G.cylinder(0.03, 0.03, 1.38, { radialSegments: 10, x, y: y0, z: z + 0.28 }), M.steel);
  addPart(ctx, parent, "top-bar", G.box(0.10, 0.05, 0.60, { x, y: y0 + 1.38, z }), M.steel);
  addPart(ctx, parent, "bin-body", G.box(0.34, 0.62, 0.44, { x, y: y0 + 0.62, z }), M.steel);
  addPart(ctx, parent, "bin-hood", G.box(0.38, 0.05, 0.52, { x, y: y0 + 1.06, z }), M.steel);
}

/** 1:1 复古九球莲花庭院灯（1顶+4上+4下，实训大楼[18] / 校门[4][5][7][8] 近景精确还原） */
function buildNineGlobeLamp(ctx, parent, x, z, y0, M) {
  // 八角喇叭形不锈钢底座
  addPart(ctx, parent, "base-low", G.cylinder(0.24, 0.34, 0.16, { radialSegments: 8, x, y: y0, z }), M.steel);
  addPart(ctx, parent, "base-cone", G.cylinder(0.11, 0.24, 0.72, { radialSegments: 8, x, y: y0 + 0.16, z }), M.steel);
  // 校门[7][8] 灯顶低于椰冠，灯杆和灯颈采用同一高度基准。
  addPart(ctx, parent, "pole", G.cylinder(0.065, 0.095, 3.08, { radialSegments: 10, x, y: y0 + 0.88, z }), M.lampPole);
  // 倒梯形半透明暖黄六角灯笼颈（实拍极有辨识度！）
  const neckY = y0 + 3.96;
  addPart(ctx, parent, "neck-lantern", G.cylinder(0.34, 0.12, 1.05, { radialSegments: 6, openEnded:true, x, y: neckY, z }), M.lampNeck);
  addPart(ctx, parent, "neck-cap", G.cylinder(0.42, 0.34, 0.12, { radialSegments: 6, x, y: neckY + 1.05, z }), M.lampPole);

  const cage = [];
  for (let i=0;i<6;i++) {
    const a = i*Math.PI/3;
    const corner = (r,y) => [x+Math.sin(a)*r,neckY+y,z+Math.cos(a)*r];
    cage.push(G.tube([corner(0.12,0),corner(0.34,1.05)],0.017,{radialSegments:6,tubularSegments:1}));
  }
  addPart(ctx,parent,"neck-frame",mergeGeos(cage),M.lampPole);
  const headY = neckY + 1.15;
  // 1) 顶心主球（高出 1.25m）
  addPart(ctx, parent, "center-stem", G.cylinder(0.03, 0.04, 1.15, { radialSegments: 8, x, y: headY, z }), M.lampPole);
  addPart(ctx, parent, "globe-top", G.sphere(0.21, { x, y: headY + 1.25, z, widthSegments: 12, heightSegments: 10 }), M.lampGlobe);

  // 2) 上层 4 盏弯臂莲花杯球灯 + 下层 4 盏宽弯臂莲花杯球灯（交错 45°）
  for (let i = 0; i < 4; i++) {
    const a1 = (i * Math.PI) / 2;
    const gx1 = x + Math.cos(a1) * 0.52, gz1 = z + Math.sin(a1) * 0.52, gy1 = headY + 0.72;
    addPart(ctx, parent, `arm-u-${i}`, G.tube([
      [x, headY + 0.22, z],
      [x + Math.cos(a1) * 0.34, headY + 0.18, z + Math.sin(a1) * 0.34],
      [gx1, gy1 - 0.16, gz1],
    ], 0.022, { tubularSegments: 8, radialSegments: 5 }), M.lampPole);
    addPart(ctx, parent, `cup-u-${i}`, G.cylinder(0.16, 0.06, 0.14, { radialSegments: 8, x: gx1, y: gy1 - 0.18, z: gz1 }), M.lampCup);
    addPart(ctx, parent, `globe-u-${i}`, G.sphere(0.18, { x: gx1, y: gy1 + 0.04, z: gz1, widthSegments: 10, heightSegments: 8 }), M.lampGlobe);

    const a2 = a1 + Math.PI / 4;
    const gx2 = x + Math.cos(a2) * 0.92, gz2 = z + Math.sin(a2) * 0.92, gy2 = headY + 0.32;
    addPart(ctx, parent, `arm-l-${i}`, G.tube([
      [x, headY + 0.08, z],
      [x + Math.cos(a2) * 0.58, headY - 0.18, z + Math.sin(a2) * 0.58],
      [gx2, gy2 - 0.16, gz2],
    ], 0.022, { tubularSegments: 8, radialSegments: 5 }), M.lampPole);
    addPart(ctx, parent, `cup-l-${i}`, G.cylinder(0.16, 0.06, 0.14, { radialSegments: 8, x: gx2, y: gy2 - 0.18, z: gz2 }), M.lampCup);
    addPart(ctx, parent, `globe-l-${i}`, G.sphere(0.18, { x: gx2, y: gy2 + 0.04, z: gz2, widthSegments: 10, heightSegments: 8 }), M.lampGlobe);
  }
}

/** 独一无二的分叉阔叶大乔木（二级自然分叉 + 24~32 簇不规则起伏碎叶冠层，彻底告别圆球棒棒糖） */
function buildUniqueBroadleafTree(ctx, parent, { x, z, h = 12.0, crownR = 3.8, airy = false, seed = 1 }, M) {
  const rng = makeRng(seed);
  const barkMat = seed % 2 === 0 ? M.treeBarkDark : M.treeBarkGrey;
  const wallTree = seed === 1111 || seed === 1222;
  const forkY = h * (wallTree ? 0.22 : 0.28 + rng() * 0.09);
  const rBase = 0.22 + (h / 14) * 0.14;
  const leanX = (rng() - 0.5) * 0.50, leanZ = (rng() - 0.5) * 0.50;

  // 主干与根盘
  addPart(ctx, parent, "trunk", G.tube([
    [x, 0.0, z],
    [x + leanX * 0.4, forkY * 0.5, z + leanZ * 0.4],
    [x + leanX, forkY, z + leanZ],
  ], rBase * 0.85, { tubularSegments: 6, radialSegments: 7 }), barkMat);
  addPart(ctx, parent, "root-flare", G.cylinder(rBase * 0.88, rBase * 1.38, 0.72, { radialSegments: 8, x, y: 0.0, z }), barkMat);

  const gLight = [], gMid = [], gDark = [];
  const nBranches = wallTree ? 9 : 5 + (seed % 2);
  const crownBaseY = forkY + h * (wallTree ? 0.09 : 0.14);
  for (let b = 0; b < nBranches; b++) {
    const ang = (b / nBranches) * Math.PI * 2 + rng() * 0.52;
    const reach = crownR * (0.55 + rng() * 0.38);
    const tipY = forkY + h * ((wallTree && b % 2 ? 0.14 : 0.36) + rng() * 0.22);
    const tx = x + leanX + Math.cos(ang) * reach;
    const tz = z + leanZ + Math.sin(ang) * reach;
    const mx = x + leanX + Math.cos(ang) * reach * 0.52;
    const mz = z + leanZ + Math.sin(ang) * reach * 0.52;
    const my = (forkY + tipY) * 0.52;

    addPart(ctx, parent, `branch-${b}`, G.tube([
      [x + leanX, forkY - 0.15, z + leanZ],
      [mx, my, mz],
      [tx, tipY, tz],
    ], rBase * 0.32, { tubularSegments: 5, radialSegments: 5 }), barkMat);

    // 二级细枝分叉
    for (const sgn of [-1, 1]) {
      const subAng = ang + sgn * (0.45 + rng() * 0.35);
      const subLen = crownR * (0.30 + rng() * 0.22);
      const sx = mx + Math.cos(subAng) * subLen;
      const sz = mz + Math.sin(subAng) * subLen;
      const sy = my + h * (0.14 + rng() * 0.12);
      addPart(ctx, parent, `sub-${b}-${sgn > 0 ? 1 : 0}`, G.tube([
        [mx, my, mz], [sx, sy, sz],
      ], rBase * 0.16, { tubularSegments: 3, radialSegments: 4 }), barkMat);
    }

    // 每条主枝生成 3~4 簇交错真叶卡片（彻底告别实心叶球）
    const ecCrownCenter = [x + leanX, forkY + h * 0.34, z + leanZ];
    const nClusters = wallTree ? (airy ? 4 : 7) : (airy ? 3 : 4);
    for (let c = 0; c < nClusters; c++) {
      const ca = ang + (rng() - 0.5) * 1.45;
      const cd = (0.15 + rng() * 0.85) * (crownR * 0.48);
      const cx = tx + Math.cos(ca) * cd * 0.72;
      const cz = tz + Math.sin(ca) * cd * 0.72;
      const cy = Math.max(crownBaseY, tipY + (rng() - 0.35) * 1.8);
      const cr = (airy ? 1.15 : 1.38) + rng() * 0.45;
      const geo = makeLeafCardCluster(cx, cy, cz, cr, cr * 0.68, cr, {
        cards: airy ? 5 : 7, rng, crownCenter: ecCrownCenter, cardScale: 1.38,
      });
      if (cy > h * 0.74) gLight.push(geo);
      else if (c % 2 === 0) gMid.push(geo);
      else gDark.push(geo);
    }
  }
  const ecCrownCenter = [x + leanX, forkY + h * 0.34, z + leanZ];
  // 树冠顶部错落真叶收冠
  for (let a = 0; a < 3; a++) {
    const ang = (a / 3) * Math.PI * 2 + rng() * 0.8;
    const dist = rng() * crownR * 0.35;
    const cr = crownR * (airy ? 0.38 : 0.45);
    gLight.push(makeLeafCardCluster(
      x + leanX + Math.cos(ang) * dist,
      h - crownR * (0.26 + rng() * 0.14),
      z + leanZ + Math.sin(ang) * dist,
      cr, cr * 0.65, cr,
      { cards: airy ? 5 : 7, rng, crownCenter: ecCrownCenter, cardScale: 1.42 },
    ));
  }
  const ecCardMats = getFloraCardMats(ctx, "broadleaf");
  if (gLight.length) addPart(ctx, parent, "canopy-light", mergeGeos(gLight), ecCardMats.light);
  if (gMid.length) addPart(ctx, parent, "canopy-mid", mergeGeos(gMid), ecCardMats.mid);
  if (gDark.length) addPart(ctx, parent, "canopy-dark", mergeGeos(gDark), ecCardMats.dark);
}

function buildCourtyardTree(ctx, parent, x, z, h, r, seed, M) {
  const rng = makeRng(seed);
  const branches = [G.cylinder(0.085,0.16,1.48,{x,y:0.06,z,radialSegments:9})];
  const leaves = [];
  for (let i=0; i<11; i++) {
    const a = i*2.4+0.3*rng();
    const reach = (0.32+0.64*rng())*r;
    const dx = reach*Math.cos(a), dz = reach*Math.sin(a);
    const y = h*(0.83+0.22*rng())-reach*0.45;
    branches.push(G.tube([[x,1.21,z],[x+dx*0.65,1.92,z+dz*0.65],[x+dx,y,z+dz]],
      0.045,{tubularSegments:6,radialSegments:5}));
    for (let j=0; j<4; j++) {
      const t = 0.43+0.17*j, w = 0.49+0.19*rng();
      leaves.push(makeLeafCardCluster(x+dx*t,1.17+(y-1.17)*t,z+dz*t,w,0.72,w,{
        cards:7,rng,cardScale:1.32,crownCenter:[x,2.6,z],
      }));
    }
  }
  addPart(ctx,parent,"forks",mergeGeos(branches),M.treeBarkDark);
  addPart(ctx,parent,"foliage",mergeGeos(leaves),getFloraCardMats(ctx,"shrub").dark);
}
