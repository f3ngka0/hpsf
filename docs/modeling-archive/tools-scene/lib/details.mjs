// tools/scene/lib/details.mjs
// 校门细节件库：圆窗洞、方窗、空调外机、立面分缝、五球路灯、岗亭、道闸、
// 圆形花池、公告牌、伸缩门、竖向牌匾、文字牌匾。
// 约定：世界坐标（x 东 / y 上 / -z 北），facing 表示部件正对的方向。
//
// facing: "x+"（东立面）、"x-"（西立面）、"z+"（南立面）、"z-"（北立面）

import { G, addPart } from "./glb.mjs";

const FACING = {
  "x+": { along: "x", sign: 1, rotY: Math.PI / 2 },
  "x-": { along: "x", sign: -1, rotY: -Math.PI / 2 },
  "z+": { along: "z", sign: 1, rotY: 0 },
  "z-": { along: "z", sign: -1, rotY: Math.PI },
};

export function facingInfo(facing) {
  const f = FACING[facing];
  if (!f) throw new Error(`bad facing ${facing}`);
  return f;
}

/** 墙面上的一块盒子：u=沿墙水平坐标，v=高度，n=法向偏移中心 */
function wallBox(along, u, v, n, w, h, d) {
  return along === "x" ? G.box(d, h, w, { x: n, y: v, z: u }) : G.box(w, h, d, { x: u, y: v, z: n });
}

/** 圆窗洞：白石外圈 + 深绿玻璃 + 内侧暗壁。x/y/z 为墙面上的圆心（坐标按 facing 解释）。 */
export function addCircleWindow(ctx, parent, name, { x, y, z, r = 0.55, facing = "x+", mats }) {
  const f = facingInfo(facing);
  const depth = f.sign * (f.along === "x" ? x : z);
  const glassN = f.sign * 0.03, backN = -f.sign * 0.28;
  const alongX = f.along === "x";
  const cyl = (radius, thick, n, mat) =>
    addPart(
      ctx,
      parent,
      `${name}-${mat === mats.glass ? "glass" : mat === mats.dark ? "back" : "frame"}`,
      alongX
        ? G.cylinder(radius, radius, thick, { base: false, radialSegments: 30, rotZ: Math.PI / 2, x: depth + n, y, z })
        : G.cylinder(radius, radius, thick, { base: false, radialSegments: 30, rotX: Math.PI / 2, x, y, z: depth + n }),
      mat
    );
  cyl(r, 0.04, glassN, mats.glass);
  cyl(r * 0.98, 0.05, backN, mats.dark);
  // 凹入内壁（避免玻璃贴脸）
  addPart(
    ctx,
    parent,
    `${name}-sleeve`,
    alongX
      ? G.cylinder(r - 0.02, r - 0.02, 0.3, { base: false, openEnded: true, radialSegments: 30, rotZ: Math.PI / 2, x: depth - f.sign * 0.13, y, z })
      : G.cylinder(r - 0.02, r - 0.02, 0.3, { base: false, openEnded: true, radialSegments: 30, rotX: Math.PI / 2, x, y, z: depth - f.sign * 0.13 }),
    mats.dark
  );
  addPart(
    ctx,
    parent,
    `${name}-ring`,
    G.torus(r + 0.02, 0.07, {
      rotY: alongX ? Math.PI / 2 : 0,
      x: alongX ? depth + glassN : x,
      y,
      z: alongX ? z : depth + glassN,
      radialSegments: 8,
      tubularSegments: 40,
    }),
    mats.frame
  );
}

/** 带框方窗（默认深色玻璃 + 白石窗框）。w/h 为洞口宽高。 */
export function addSquareWindow(ctx, parent, name, { x, y, z, w = 1.0, h = 1.5, facing = "x+", mats }) {
  const f = facingInfo(facing);
  const base = f.along === "x" ? x : z;
  const t = 0.09; // 框厚
  const n = f.sign * 0.05;
  addPart(ctx, parent, `${name}-glass`, wallBox(f.along, f.along === "x" ? z : x, y, base + f.sign * 0.01, w, h, 0.05), mats.glass);
  for (const [tag, u, v, ww, hh] of [
    ["top", 0, h / 2 + t / 2, w + t * 2, t],
    ["bottom", 0, -h / 2 - t / 2, w + t * 2, t],
    ["left", -w / 2 - t / 2, 0, t, h],
    ["right", w / 2 + t / 2, 0, t, h],
  ]) {
    const uu = f.along === "x" ? z + u : x + u;
    addPart(ctx, parent, `${name}-${tag}`, wallBox(f.along, uu, y + v, base + n, ww, hh, 0.12), mats.frame);
  }
}

/** 空调外机（含支架与小格栅）。 */
export function addAcUnit(ctx, parent, name, { x, y, z, facing = "x+", mats }) {
  const f = facingInfo(facing);
  const base = f.along === "x" ? x : z;
  addPart(ctx, parent, name, wallBox(f.along, f.along === "x" ? z : x, y, base + f.sign * 0.25, 0.82, 0.56, 0.34), mats.acUnit);
  // 格栅
  for (let i = 0; i < 5; i++) {
    addPart(
      ctx,
      parent,
      `${name}-grille-${i}`,
      wallBox(f.along, (f.along === "x" ? z : x) - 0.3 + i * 0.15, y - 0.14, base + f.sign * 0.43, 0.7, 0.035, 0.02),
      mats.dark
    );
  }
  // 支架
  addPart(ctx, parent, `${name}-bracket`, wallBox(f.along, f.along === "x" ? z : x, y - 0.34, base + f.sign * 0.22, 0.7, 0.05, 0.42), mats.steel);
}

/**
 * 立面分缝：在墙面加浅凹槽（深色细条），模拟石材/瓷砖接缝。
 * ys: 水平缝的 y 值；jointsU: 竖缝沿墙水平坐标。
 */
export function addFacadeJoints(
  ctx,
  parent,
  name,
  { x, z0, z1, ys = [], jointsU = [], facing = "x+", mats, width = 0.008, depth = 0.008, proud = 0.010, proudV = null }
) {
  const f = facingInfo(facing);
  const base = f.along === "x" ? x : z;
  const lo = yRange(ys);
  // 横缝与竖缝法向偏移差 4mm，避免两组细条在交叉处共面（z-fight / 共面三角形）
  const hu = proud + depth / 2;
  const vu = (proudV ?? proud - 0.004) + depth / 2;
  for (const [i, y] of ys.entries()) {
    addPart(
      ctx,
      parent,
      `${name}-h-${i}`,
      f.along === "x"
        ? G.box(depth, width, z1 - z0, { x: base + f.sign * hu, y, z: (z0 + z1) / 2 })
        : G.box(z1 - z0, width, depth, { x: (z0 + z1) / 2, y, z: base + f.sign * hu }),
      mats.joint
    );
  }
  for (const [i, u] of jointsU.entries()) {
    addPart(
      ctx,
      parent,
      `${name}-v-${i}`,
      f.along === "x"
        ? G.box(depth, lo.height, width, { x: base + f.sign * vu, y: lo.center, z: u })
        : G.box(width, lo.height, depth, { x: u, y: lo.center, z: base + f.sign * vu }),
      mats.joint
    );
  }
}

function yRange(ys) {
  if (!ys.length) return { center: 0, height: 1 };
  const min = Math.min(...ys), max = Math.max(...ys);
  return { center: (min + max) / 2, height: Math.max(0.1, max - min) };
}

/** 五球路灯（校门前棕榈道同款）。y 为地面高度。 */
export function addFiveBallLamp(ctx, parent, name, { x, z, y = 0, height = 4.7, mats }) {
  addPart(ctx, parent, `${name}-base`, G.cylinder(0.34, 0.42, 0.2, { radialSegments: 18, x, y, z }), mats.dark);
  addPart(ctx, parent, `${name}-pole`, G.cylinder(0.075, 0.11, height, { radialSegments: 14, x, y: y + 0.2, z }), mats.steel);
  const top = y + height;
  const arms = [
    [0, 0],
    [1, 0.42],
    [2, 0.42],
    [3, 0.42],
    [4, 0.42],
  ];
  for (const [i, dist] of arms) {
    const ang = (i / 5) * Math.PI * 2;
    const bx = x + Math.cos(ang) * dist;
    const bz = z + Math.sin(ang) * dist;
    if (dist > 0) {
      addPart(ctx, parent, `${name}-arm-${i}`, G.tube([[x, top - 0.55, z], [x + Math.cos(ang) * 0.16, top - 0.2, z + Math.sin(ang) * 0.16], [bx, top, bz]], 0.032, { radialSegments: 6, tubularSegments: 8 }), mats.steel);
    }
    addPart(ctx, parent, `${name}-ball-${i}`, G.sphere(0.17, { x: bx, y: top + 0.06, z: bz }), mats.lamp);
  }
  addPart(ctx, parent, `${name}-cap`, G.cylinder(0.12, 0.16, 0.28, { radialSegments: 12, x, y: top + 0.02, z }), mats.steel);
}

/** 门卫岗亭（蓝顶白墙 + 玻璃窗）。rotY 绕 Y 轴旋转。 */
export function addGuardBooth(ctx, parent, name, { x, z, y = 0, w = 2.4, d = 2.1, h = 2.7, mats }) {
  addPart(ctx, parent, `${name}-plinth`, G.box(w + 0.3, 0.12, d + 0.3, { x, y: y + 0.06, z }), mats.plinth);
  addPart(ctx, parent, `${name}-wall-low`, G.box(w, 0.9, d, { x, y: y + 0.12 + 0.45, z }), mats.boothWall);
  addPart(ctx, parent, `${name}-glass-n`, G.box(w - 0.16, 1.05, 0.06, { x, y: y + 1.55, z: z + d / 2 }), mats.glass);
  addPart(ctx, parent, `${name}-glass-s`, G.box(w - 0.16, 1.05, 0.06, { x, y: y + 1.55, z: z - d / 2 }), mats.glass);
  addPart(ctx, parent, `${name}-glass-w`, G.box(0.06, 1.05, d - 0.16, { x: x - w / 2, y: y + 1.55, z }), mats.glass);
  addPart(ctx, parent, `${name}-glass-e`, G.box(0.06, 1.05, d - 0.16, { x: x + w / 2, y: y + 1.55, z }), mats.glass);
  addPart(ctx, parent, `${name}-beam`, G.box(w, 0.5, d, { x, y: y + 2.35, z }), mats.boothWall);
  addPart(ctx, parent, `${name}-roof`, G.box(w + 0.55, 0.16, d + 0.55, { x, y: y + 2.68, z }), mats.blueRoof);
  addPart(ctx, parent, `${name}-roof-edge`, G.box(w + 0.35, 0.12, d + 0.35, { x, y: y + 2.56, z }), mats.white);
}

/** 道闸（立柱 + 横杆）。armLen 沿 z 方向伸出。 */
export function addBarrierArm(ctx, parent, name, { x, z, y = 0, armLen = 6, mats, dir = 1 }) {
  addPart(ctx, parent, `${name}-post`, G.box(0.34, 1.15, 0.34, { x, y: y + 0.58, z }), mats.dark);
  addPart(ctx, parent, `${name}-arm`, G.box(0.1, 0.12, armLen, { x, y: y + 1.05, z: z + (dir * armLen) / 2 }), mats.barrier);
  addPart(ctx, parent, `${name}-arm-stripe`, G.box(0.11, 0.13, armLen * 0.18, { x, y: y + 1.05, z: z + dir * armLen * 0.55 }), mats.white);
}

/** 圆形红砖花池（可种棕榈）。 */
export function addRingPlanter(ctx, parent, name, { x, z, y = 0, r = 1.6, h = 0.42, mats }) {
  addPart(ctx, parent, `${name}-wall`, G.cylinder(r, r + 0.06, h, { radialSegments: 32, x, y, z }), mats.brick);
  addPart(ctx, parent, `${name}-rim`, G.cylinder(r + 0.1, r + 0.1, 0.07, { radialSegments: 32, x, y: y + h, z }), mats.rimStone);
  addPart(ctx, parent, `${name}-soil`, G.cylinder(r - 0.12, r - 0.12, 0.05, { radialSegments: 28, x, y: y + h - 0.08, z }), mats.soil);
}

/** 蓝色公告牌（贴图 + 背板 + 立柱）。 */
export function addNoticeBoard(ctx, parent, name, { x, y, z, w = 2.1, h = 1.6, facing = "x+", matBoard, mats }) {
  const f = facingInfo(facing);
  const rotY = f.rotY;
  const alongX = f.along === "x";
  // 背板
  const backing = alongX
    ? G.box(0.12, h + 0.12, w + 0.12, { x, y, z })
    : G.box(w + 0.12, h + 0.12, 0.12, { x, y, z });
  addPart(ctx, parent, `${name}-back`, backing, mats.dark);
  addPart(
    ctx,
    parent,
    `${name}-face`,
    G.plane(w, h, { rotY, x: alongX ? x + f.sign * 0.075 : x, y, z: alongX ? z : z + f.sign * 0.075, uvFlipV: true }),
    matBoard
  );
  // 立柱
  for (const [i, u] of [-w / 2 + 0.12, w / 2 - 0.12].entries()) {
    const top = y + h / 2 + 0.04;
    addPart(
      ctx,
      parent,
      `${name}-post-${i}`,
      alongX
        ? G.box(0.1, top, 0.1, { x, y: top / 2, z: z + u })
        : G.box(0.1, top, 0.1, { x: x + u, y: top / 2, z }),
      mats.steel
    );
  }
}

/** 伸缩门（竖向金属片 + 上下导轨 + 两端立柱）。沿 z 方向。 */
export function addRetractableDoor(ctx, parent, name, { x, z0, z1, y = 0, h = 1.55, mats }) {
  const span = z1 - z0;
  const n = Math.max(3, Math.round(span / 0.22));
  for (let i = 0; i <= n; i++) {
    addPart(ctx, parent, `${name}-slat-${i}`, G.box(0.035, h, 0.075, { x, y: y + h / 2 + 0.06, z: z0 + (span * i) / n }), mats.steel);
  }
  addPart(ctx, parent, `${name}-rail-top`, G.box(0.09, 0.08, span, { x, y: y + h + 0.1, z: z0 + span / 2 }), mats.steel);
  addPart(ctx, parent, `${name}-rail-bottom`, G.box(0.07, 0.05, span, { x, y: y + 0.03, z: z0 + span / 2 }), mats.steel);
  for (const [i, z] of [z0, z1].entries()) {
    addPart(ctx, parent, `${name}-post-${i}`, G.cylinder(0.09, 0.09, h + 0.25, { radialSegments: 12, x, y, z }), mats.steel);
  }
}

/** 文字/牌匾平面：w 沿墙面水平方向、h 垂直；UV 已按 glTF 约定翻转 V。 */
export function addTextPlane(ctx, parent, name, { x, y, z, w, h, facing = "x+", mat, offset = 0.03 }) {
  const f = facingInfo(facing);
  const n = f.sign * offset;
  addPart(
    ctx,
    parent,
    name,
    G.plane(w, h, {
      rotY: f.rotY,
      x: f.along === "x" ? x + n : x,
      y,
      z: f.along === "x" ? z : z + n,
      uvFlipV: true,
    }),
    mat
  );
}

/** 平面牌匾的外框（石框/铜框），供竖向牌匾使用。 */
export function addPlaqueFrame(ctx, parent, name, { x, y, z, w, h, facing = "x+", mat, t = 0.06 }) {
  const f = facingInfo(facing);
  addTextPlane(ctx, parent, `${name}-frame`, { x, y, z, w: w + t * 2, h: h + t * 2, facing, mat, offset: 0.018 });
}
