// tools/scene/lib/vehicles.mjs
// 合批 3D 车辆生成器：电动车/电瓶车、自行车、校园双轮木板手推车（实拍车棚标配，低 drawcall 高真实度）
import { THREE, G, material, addPart } from "./glb.mjs";
import { mergeGeos } from "./flora.mjs";

export function makeVehicleMaterials(ctx, prefix = "veh") {
  return {
    tire: material(ctx, `${prefix}-tire`, { color: "#4e5256", roughness: 0.88 }),
    metal: material(ctx, `${prefix}-metal`, { color: "#b6bcc2", roughness: 0.36, metalness: 0.55 }),
    seat: material(ctx, `${prefix}-seat`, { color: "#585c60", roughness: 0.78 }),
    bodyWhite: material(ctx, `${prefix}-white`, { color: "#ecece6", roughness: 0.42 }),
    bodyBlue: material(ctx, `${prefix}-blue`, { color: "#7aaec8", roughness: 0.42 }),
    bodyPink: material(ctx, `${prefix}-pink`, { color: "#d698a6", roughness: 0.44 }),
    bodyGrey: material(ctx, `${prefix}-grey`, { color: "#8c9298", roughness: 0.44 }),
    bodyRed: material(ctx, `${prefix}-red`, { color: "#c4665e", roughness: 0.44 }),
    cartWood: material(ctx, `${prefix}-cart-wood`, { color: "#b08468", roughness: 0.82 }),
  };
}

/** 批量构建停放的电动车（支持任意朝向 rotY：0 = 车头朝 +z，Math.PI/2 = 车头朝 +x） */
export function buildScooterBatch(ctx, parent, namePrefix, scooters, VM) {
  const tires = [], metals = [], seats = [];
  const bodies = { white: [], blue: [], pink: [], grey: [], red: [] };

  const rotPt = (lx, lz, cx, cz, rotY) => {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    return [cx + lx * c + lz * s, cz - lx * s + lz * c];
  };

  for (const sc of scooters) {
    const { x, z, y = 0.08, rotY = 0, color = "white" } = sc;
    const bList = bodies[color] || bodies.white;
    // 前后轮（沿局部 z 轴分布：后轮 -0.52，前轮 +0.54）
    for (const wz of [-0.52, 0.54]) {
      const [wx, wzW] = rotPt(0, wz, x, z, rotY);
      tires.push(G.cylinder(0.22, 0.22, 0.11, {
        x: wx, y: y + 0.22, z: wzW, rotZ: Math.PI / 2, rotY, radialSegments: 10,
      }));
    }
    // 脚踏底盘 + 后车身外壳 + 车头护板
    const [bx, bz] = rotPt(0, -0.08, x, z, rotY);
    bList.push(G.box(0.42, 0.24, 1.05, { x: bx, y: y + 0.36, z: bz, rotY }));
    const [hx, hz] = rotPt(0, 0.44, x, z, rotY);
    bList.push(G.box(0.40, 0.56, 0.28, { x: hx, y: y + 0.62, z: hz, rotY }));
    // 车座
    const [sx, sz] = rotPt(0, -0.24, x, z, rotY);
    seats.push(G.box(0.32, 0.14, 0.62, { x: sx, y: y + 0.68, z: sz, rotY }));
    // 车把与后视镜杆 + 尾箱
    const [hbX, hbZ] = rotPt(0, 0.48, x, z, rotY);
    metals.push(G.box(0.64, 0.05, 0.05, { x: hbX, y: y + 0.96, z: hbZ, rotY }));
    metals.push(G.cylinder(0.025, 0.025, 0.36, { x: hbX, y: y + 0.64, z: hbZ, radialSegments: 6 }));
    if (sc.box) {
      const [tx, tz] = rotPt(0, -0.66, x, z, rotY);
      bList.push(G.box(0.34, 0.28, 0.32, { x: tx, y: y + 0.78, z: tz, rotY }));
    }
  }

  if (tires.length) addPart(ctx, parent, `${namePrefix}-tires`, mergeGeos(tires), VM.tire);
  if (metals.length) addPart(ctx, parent, `${namePrefix}-metals`, mergeGeos(metals), VM.metal);
  if (seats.length) addPart(ctx, parent, `${namePrefix}-seats`, mergeGeos(seats), VM.seat);
  for (const [k, arr] of Object.entries(bodies)) {
    if (!arr.length) continue;
    const mat = k === "blue" ? VM.bodyBlue : k === "pink" ? VM.bodyPink : k === "grey" ? VM.bodyGrey : k === "red" ? VM.bodyRed : VM.bodyWhite;
    addPart(ctx, parent, `${namePrefix}-body-${k}`, mergeGeos(arr), mat);
  }
}

/** 批量构建停放的校园自行车 */
export function buildBicycleBatch(ctx, parent, namePrefix, bikes, VM) {
  const tires = [], frames = [], seats = [];
  const rotPt = (lx, lz, cx, cz, rotY) => {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    return [cx + lx * c + lz * s, cz - lx * s + lz * c];
  };
  for (const bk of bikes) {
    const { x, z, y = 0.08, rotY = 0 } = bk;
    if (bk.spoked) {
      // 近景车辆在同一局部平面构造车架、轮轴与辐条，最后整体转向。
      const world=geo=>geo.rotateY(rotY).translate(x,y,z);
      const link=(a,b,r=.022)=>frames.push(world(G.tube([a,b],r,{tubularSegments:1,radialSegments:5})));
      const hub=off=>[0,.32,off];
      for(const off of [-.52,.52]){
        tires.push(world(new THREE.TorusGeometry(.294,.026,6,24).rotateY(Math.PI/2).translate(...hub(off))));
        for(let i=0;i<8;i++){
          const a=i*Math.PI/8,dy=.295*Math.cos(a),dz=.295*Math.sin(a);
          link([0,.32+dy,off+dz],[0,.32-dy,off-dz],.006);
        }
      }
      const seat=[0,.81,-.18],crank=[0,.31,-.09],head=[0,.71,.38];
      link(hub(-.52),seat); link(hub(-.52),crank); link(seat,crank);
      link(seat,head); link(crank,head); link(head,hub(.52)); link(head,[0,.96,.35]);
      link([-.27,.96,.35],[.27,.96,.35]); link(crank,[-.17,.012,-.23],.014);
      seats.push(world(G.box(.18,.079,.27,{y:.85,z:-.18})));
      continue;
    }
    for (const wz of [-0.52, 0.52]) {
      const [wx, wzW] = rotPt(0, wz, x, z, rotY);
      tires.push(G.cylinder(0.32, 0.32, 0.06, {
        x: wx, y: y + 0.32, z: wzW, rotZ: Math.PI / 2, rotY, radialSegments: 12,
      }));
    }
    const [fx, fz] = rotPt(0, 0, x, z, rotY);
    frames.push(G.box(0.05, 0.06, 0.96, { x: fx, y: y + 0.68, z: fz, rotY }));
    const [hx, hz] = rotPt(0, 0.44, x, z, rotY);
    frames.push(G.box(0.54, 0.04, 0.04, { x: hx, y: y + 0.96, z: hz, rotY }));
    const [sx, sz] = rotPt(0, -0.18, x, z, rotY);
    seats.push(G.box(0.18, 0.08, 0.28, { x: sx, y: y + 0.84, z: sz, rotY }));
  }
  if (tires.length) addPart(ctx, parent, `${namePrefix}-tires`, mergeGeos(tires), VM.tire);
  if (frames.length) addPart(ctx, parent, `${namePrefix}-frames`, mergeGeos(frames), VM.metal);
  if (seats.length) addPart(ctx, parent, `${namePrefix}-seats`, mergeGeos(seats), VM.seat);
}

/** 批量构建校园标志性双轮大轮木板手推车（实拍见南侧宿舍大车棚内成排停放！） */
export function buildPushcartBatch(ctx, parent, namePrefix, carts, VM) {
  const wheels = [], woods = [], handles = [];
  const rotPt = (lx, lz, cx, cz, rotY) => {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    return [cx + lx * c + lz * s, cz - lx * s + lz * c];
  };
  for (const ct of carts) {
    const { x, z, y = 0.08, rotY = 0 } = ct;
    // 左右大直径钢圈车轮（半径 0.42m）
    for (const lx of [-0.52, 0.52]) {
      const [wx, wz] = rotPt(lx, 0, x, z, rotY);
      wheels.push(G.cylinder(0.42, 0.42, 0.07, {
        x: wx, y: y + 0.42, z: wz, rotZ: Math.PI / 2, rotY, radialSegments: 14,
      }));
    }
    // 敞口梯形/长方木板车斗
    woods.push(G.box(0.92, 0.44, 1.32, { x, y: y + 0.62, z, rotY }));
    // 两根上翘长推把（实拍里车把斜着高翘起来停放！）
    for (const lx of [-0.34, 0.34]) {
      const [hx, hz] = rotPt(lx, 0.92, x, z, rotY);
      handles.push(G.box(0.055, 0.055, 1.15, { x: hx, y: y + 1.05, z: hz, rotY, rotX: -0.58 }));
    }
  }
  if (wheels.length) addPart(ctx, parent, `${namePrefix}-wheels`, mergeGeos(wheels), VM.tire);
  if (woods.length) addPart(ctx, parent, `${namePrefix}-woods`, mergeGeos(woods), VM.cartWood);
  if (handles.length) addPart(ctx, parent, `${namePrefix}-handles`, mergeGeos(handles), VM.metal);
}
