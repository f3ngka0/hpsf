// tools/scene/assemble.mjs
// legacy campus.glb (meshopt) -> 移除指定节点 -> 追加 regions/* 几何 -> prune -> meshopt ->
// out/campus.glb + out/campus.glb.gz.js（gzip-b91 包装，与 models/campus.glb.gz.js 同格式）
//
// 用法（在 tools/scene 下）：
//   node assemble.mjs                         # 默认移除 gate，重建 gate 占位
//   node assemble.mjs --regions gate --remove gate,gate-approach
//   node assemble.mjs --no-compress           # 输出未压缩 GLB（体积大，仅调试）
//   node assemble.mjs --encoding base64       # 兼容编码（默认 gzip-b91）

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { copyToDocument, meshopt, prune, unpartition } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { cutGround } from "./lib/cut-ground.mjs";
import { createContext, group } from "./lib/glb.mjs";
import { findCoincidentFaces } from "./lib/diagnose.mjs";
import { b91decode, b91encode } from "./data/campus-codec.mjs";
import { optimizeCampusDoc } from "./optimize_glb.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LEGACY_RAW = path.resolve(HERE, "../_campus.glb");
const LEGACY_WRAPPER = path.resolve(HERE, "campus.legacy.gz.js");
const OUT_DIR = path.resolve(HERE, "out");

function parseArgs(argv) {
  const out = { regions: ["gate"], remove: [], compress: true, optimize: true, encoding: "gzip-b91", glb: "campus.glb", js: "campus.glb.gz.js", shiftZ: 0, shiftX: 0 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--regions") out.regions = argv[++i].split(",").filter(Boolean);
    else if (a === "--parts") out.parts = new Set(argv[++i].split(",").filter(Boolean));
    else if (a === "--site-plan") out.plan = JSON.parse(fs.readFileSync(argv[++i],"utf8"));
    else if (a === "--from-site") out.fromSite = true;
    else if (a === "--remove") out.remove = argv[++i].split(",").filter(Boolean);
    else if (a === "--no-compress") out.compress = false;
    else if (a === "--no-optimize") out.optimize = false;
    else if (a === "--encoding") out.encoding = argv[++i];
    else if (a === "--glb") out.glb = argv[++i];
    else if (a === "--js") out.js = argv[++i];
    else if (a === "--shift-z") out.shiftZ = Number(argv[++i]);
    else if (a === "--shift-x") out.shiftX = Number(argv[++i]);
    else throw new Error(`unknown arg ${a}`);
  }
  if (out.parts && (!out.fromSite || out.regions.length!==1 || !out.parts.size))
    throw Error("--parts requires one --from-site region and named meshes");
  // A list replaces named subtrees only. A null entry rebuilds the whole region.
  if(out.plan){
    if(!out.fromSite || out.parts || argv.includes("--regions"))throw Error("Use --site-plan with --from-site alone");
    out.regions=Object.keys(out.plan);
    for(const names of Object.values(out.plan)){
      if(names!==null && (!Array.isArray(names)||!names.length||names.some(n=>typeof n!=="string"||!n)))
        throw Error("Expected a nonempty list of part names or null");
    }
  }
  if (out.fromSite) {
    if (!out.compress || out.remove.length || !out.regions.length) throw new Error("Site updates require compressed, named replacement regions only");
    out.optimize = false;
  }
  return out;
}

// Rebuild just the requested root nodes. The published model contains revisions
// that are not reproducible from the legacy campus and current region sources.
async function replaceSiteRegions(io, updates, regions, plan) {
  const source = fs.readFileSync(path.resolve(HERE, "../../models/campus.glb.gz.js"), "utf8");
  const meta = JSON.parse(source.match(/__HEPU_GLB_META__=(\{.*?\});/)[1]);
  const bytes = zlib.gunzipSync(b91decode(source.match(/__HEPU_GLB__campus="([^"]*)"/)[1]));
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== meta.sha256) throw new Error("Site model checksum mismatch");
  const base = await io.readBinary(bytes);
  // Named subtree updates retain the published parent transforms, sibling geometry
  // and terrain. In particular, don't replay a whole region's ground cuts.
  for(const {regionId} of regions){
    if(!plan?.[regionId])continue;
    const parts=new Set(plan[regionId]);
    const collect=doc=>{
      const found=new Map();
      const root=doc.getRoot().listScenes()[0].listChildren().find(n=>n.getName()===regionId);
      if(!root)throw Error("Missing region "+regionId);
      root.traverse(n=>{
        const name=n.getName();
        if(!parts.has(name))return;
        if(found.has(name)||(!n.getMesh()&&!n.listChildren().length))throw Error("Expected unique mesh or group "+name);
        for(let p=n.getParentNode();p&&p!==root;p=p.getParentNode()){
          if(parts.has(p.getName()))throw Error("Overlapping replacement groups for "+name);
        }
        found.set(name,n);
      });
      for(const name of parts)if(!found.has(name))throw Error("Missing mesh "+name);
      return found;
    };
    const old=collect(base),next=collect(updates);
    const copied=copyToDocument(base,updates,[...next.values()]);
    for(const [key,node] of old){
      const parent=node.getParentNode(),replacement=next.get(key);
      if(parent.getWorldMatrix().some((v,i)=>Math.abs(v-replacement.getParentNode().getWorldMatrix()[i])>1e-6))
        throw Error("Changed parent transform for "+key);
      parent.removeChild(node).addChild(copied.get(replacement));
    }
  }
  const whole=regions.filter(({regionId})=>!plan?.[regionId]);
  for (const { mod } of whole) {
    for (const cut of mod.REGION.groundCuts ?? []) cutGround(base,cut);
    for (const clip of mod.REGION.siteClips ?? []) clipLegacyPrimitives(base, base.getRoot(), clip);
  }
  const scene = base.getRoot().listScenes()[0];
  const replacements = updates.getRoot().listScenes()[0].listChildren().filter(n=>!plan?.[n.getName()]);
  const mapping = copyToDocument(base, updates, replacements);
  for (const region of replacements) {
    // An independently surveyed landmark may be a child of a larger site region.
    const {siteParent:owner,siteReplaces=[],siteAlongside} = regions.find(r=>r.regionId===region.getName()).mod.REGION;
    if (owner && regions.some(r=>r.regionId===owner)) throw Error("Replace parent or child separately");
    const parent = owner ? scene.listChildren().find(n=>n.getName()===owner) : scene;
    if (!parent) throw Error("Missing site parent "+owner);
    const matches = parent.listChildren().filter(n => n.getName() === region.getName());
    // A survey can consolidate several legacy meshes. Require the entire old
    // set on first use, and only the new root on subsequent builds.
    const old = parent.listChildren().filter(n=>siteReplaces.includes(n.getName()));
    // A new off-site block may adjoin a surveyed street without replacing its road mesh.
    const firstAddition = siteAlongside && !owner && !siteReplaces.length && !matches.length &&
      parent.listChildren().filter(n=>n.getName()===siteAlongside).length===1;
    if (matches.length===1 && !old.length) {
      parent.removeChild(matches[0]);
    } else if (!owner && !matches.length && siteReplaces.length && old.length===siteReplaces.length &&
               siteReplaces.every(id=>old.some(n=>n.getName()===id))) {
      for (const node of old) parent.removeChild(node);
    } else if (!firstAddition) throw new Error("Unexpected site roots for "+region.getName());
    parent.addChild(mapping.get(region));
  }
  await base.transform(prune({ keepLeaves: true }), unpartition());
  return base;
}

function loadLegacyRaw() {
  if (fs.existsSync(LEGACY_RAW)) return fs.readFileSync(LEGACY_RAW);
  const wrapper = fs.readFileSync(LEGACY_WRAPPER, "utf8");
  const meta = JSON.parse(wrapper.match(/window\.__HEPU_GLB_META__=(\{.*?\});/)[1]);
  if (meta.encoding !== "gzip-b91") throw new Error(`unsupported legacy encoding ${meta.encoding}`);
  const payload = wrapper.match(/window\.__HEPU_GLB__campus="([^"]*)"/)[1];
  return zlib.gunzipSync(Buffer.from(b91decode(payload)));
}

function countMeshStats(root) {
  let nodes = 0, prims = 0, tris = 0;
  for (const node of root.listNodes()) {
    nodes++;
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const p of mesh.listPrimitives()) {
      prims++;
      const idx = p.getIndices();
      tris += (idx ? idx.getCount() : p.getAttribute("POSITION")?.getCount() ?? 0) / 3;
    }
  }
  return { nodes, prims, tris: Math.round(tris) };
}

const mb = (n) => (n / 1048576).toFixed(2);

async function main() {
  const args = parseArgs(process.argv);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });
  // meshoptimizer's wasm instances must be initialised before decode/encode calls.
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;

  let doc = args.fromSite ? new Document() : await io.readBinary(new Uint8Array(loadLegacyRaw()));
  const root = doc.getRoot();
  const before = countMeshStats(root);

  // --- load region modules (their REGION.removeNodes feed the removal list) --
  const loadedRegions = [];
  for (const regionId of args.regions) {
    loadedRegions.push({ regionId, mod: await import(`./regions/${regionId}.mjs`) });
  }

  // --- remove legacy nodes -------------------------------------------------
  const removeNames = args.fromSite ? [] : [
    ...new Set([...args.remove, ...loadedRegions.flatMap(({ mod }) => mod.REGION?.removeNodes ?? [])]),
  ];
  const removed = [];
  for (const node of root.listNodes()) {
    const name = node.getName();
    if (!removeNames.includes(name)) continue;
    removed.push(name);
    node.dispose();
  }
  if (removed.length === 0 && removeNames.length) console.warn(`[warn] no nodes matched ${removeNames.join(",")}`);
  console.log(`[remove] ${removed.length ? removed.join(", ") : "(none)"}`);

  // --- 从合并节点里剥掉指定材质图元（例如 planting 里的烘焙 palm13-*） -----
  const legacyRegions = args.fromSite ? [] : loadedRegions;
  const legacyStrip = legacyRegions.flatMap(({ mod }) => mod.REGION?.legacyStripPrimitives ?? []);
  for (const strip of legacyStrip) stripLegacyPrimitives(root, strip);

  // --- legacy node edits（region 声明的局部裁剪：不删整节点） -------------
  // 例: REGION.legacyEdits = [{ node: "north-boundary-wall", worldZMax: -82 }]
  // 仅支持无旋转节点，沿世界 z 按比例缩短：保留世界 z <= worldZMax 的一段。
  const legacyEdits = legacyRegions.flatMap(({ mod }) => mod.REGION?.legacyEdits ?? []);
  for (const edit of legacyEdits) trimLegacyZ(root, edit);

  // --- legacy 局部裁剪（按世界空间盒删三角形，不删整节点） -----------------
  // 例: REGION.legacyClips = [{ node: "sports-surfaces", materials: ["sport-rail"],
  //      box: [x0,x1,z0,z1,y0,y1] }]
  const legacyClips = legacyRegions.flatMap(({ mod }) => [...(mod.REGION?.legacyClips ?? []), ...(mod.REGION?.siteClips ?? [])]);
  for (const clip of legacyClips) clipLegacyPrimitives(doc, root, clip);

  // --- append regions -----------------------------------------------------
  const ctx = createContext(doc);
  for (const { regionId, mod } of loadedRegions) {
    const nodesBefore = ctx.stats.nodes;
    const regionNode = group(ctx, regionId);
    const anchor = (mod.REGION?.anchor ?? [0, 0, 0]).map(Number);
    regionNode.setTranslation([anchor[0] + args.shiftX, anchor[1], anchor[2] + args.shiftZ]);
    const deg = mod.REGION?.rotationDeg ?? 0;
    if (deg) {
      const a = (deg * Math.PI) / 180;
      regionNode.setRotation([0, Math.sin(a / 2), 0, Math.cos(a / 2)]);
    }
    console.log(`[region] ${regionId}: anchor=(${anchor[0] + args.shiftX}, ${anchor[1]}, ${anchor[2] + args.shiftZ}) rot=${deg}deg`);
    const info = mod.build(doc, ctx, regionNode) ?? {};
    console.log(`[region] ${regionId}: +${ctx.stats.nodes - nodesBefore} nodes / ${ctx.stats.triangles} tris total`);
  }
  const diagAll = {};
  for (const { regionId } of loadedRegions) {
    const diag = findCoincidentFaces(root, regionId);
    diagAll[regionId] = diag;
    console.log(`[diagnose] ${regionId}: ${diag.triangles} tris, coincident=${diag.coincidentTriangles}`,
      diag.coincidentTriangles ? JSON.stringify(diag.byMaterial) : "(none)");
  }
  fs.writeFileSync(path.join(OUT_DIR, "diagnose_corridor.json"), JSON.stringify(diagAll, null, 2) + "\n");

  // --- cleanup unused legacy meshes/materials/textures --------------------
  await doc.transform(prune());

  // --- mega-optimizer: simplify edge, atlas signs, merge mats, WebP -------
  if (args.optimize) {
    await optimizeCampusDoc(doc);
  }

  // --- compression --------------------------------------------------------
  if (args.compress) {
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "high" }));
  } else {
    // drop the legacy compression extension so the plain GLB is valid
    const ext = doc.getRoot().listExtensionsUsed().find((e) => e.extensionName === "EXT_meshopt_compression");
    if (ext) ext.dispose();
  }

  if (args.fromSite) doc = await replaceSiteRegions(io, doc, loadedRegions,
    args.parts ? {[args.regions[0]]:[...args.parts]} : args.plan);
  const glb = await io.writeBinary(doc);
  const glbBytes = Buffer.from(glb);
  const glbPath = path.join(OUT_DIR, args.glb);
  fs.writeFileSync(glbPath, glbBytes);

  // --- wrapper (same shape as models/campus.glb.gz.js) --------------------
  const gz = zlib.gzipSync(glbBytes, { level: 9 });
  const sha = crypto.createHash("sha256").update(glbBytes).digest("hex");
  let meta, payload;
  if (args.encoding === "gzip-b91") {
    payload = b91encode(new Uint8Array(gz));
    meta = { binary: "campus.glb", encoding: "gzip-b91", bytes: glbBytes.length, packed: gz.length, sha256: sha };
  } else {
    payload = glbBytes.toString("base64");
    meta = { binary: "campus.glb", encoding: "base64", bytes: glbBytes.length, parts: [], sha256: sha };
  }
  const header = `/* Rebuilt campus.glb (Meshopt + gzip-b91, ${mb(gz.length)} MB from ${mb(glbBytes.length)} MB) — tools/scene/assemble.mjs */`;
  const wrapper = `${header}\nwindow.__HEPU_GLB_META__=${JSON.stringify(meta)};\nwindow.__HEPU_GLB__campus=${JSON.stringify(payload)};\n`;
  const jsPath = path.join(OUT_DIR, args.js);
  fs.writeFileSync(jsPath, wrapper);

  const stats = countMeshStats(doc.getRoot());
  console.log(`[out] ${glbPath} ${mb(glbBytes.length)} MB`);
  console.log(`[out] ${jsPath} ${mb(wrapper.length)} MB chars (gzip ${mb(gz.length)} MB, payload ${mb(payload.length)} MB)`);
  console.log(`[stats] before: ${before.nodes} nodes / ${before.prims} prims / ~${before.tris} tris`);
  console.log(`[stats] after:  ${stats.nodes} nodes / ${stats.prims} prims / ~${stats.tris} tris (removed ${removed.length}, added ${ctx.stats.nodes})`);
  console.log(`[stats] extensions: ${root.listExtensionsUsed().map((e) => e.extensionName).join(", ") || "(none)"}`);
}

function stripLegacyPrimitives(root, { node: name, materials = [] }) {
  const node = root.listNodes().find((n) => n.getName() === name);
  if (!node || !node.getMesh()) {
    console.warn(`[legacy-strip] node not found: ${name}`);
    return;
  }
  const mesh = node.getMesh();
  let prims = 0, tris = 0;
  for (const prim of mesh.listPrimitives()) {
    const mn = prim.getMaterial()?.getName?.() || "";
    if (!materials.includes(mn)) continue;
    const idx = prim.getIndices();
    tris += (idx ? idx.getCount() : 0) / 3;
    prims++;
    mesh.removePrimitive(prim);
    prim.dispose();
  }
  console.log(`[legacy-strip] ${name}: removed ${prims} prims / ${Math.round(tris)} tris`);
}

function clipLegacyPrimitives(doc, root, { node: name, materials = null, box }) {
  const node = root.listNodes().find((n) => n.getName() === name);
  if (!node || !node.getMesh()) {
    console.warn(`[legacy-clip] node not found: ${name}`);
    return;
  }
  const rot = node.getRotation();
  if (Math.abs(rot[0]) + Math.abs(rot[1]) + Math.abs(rot[2]) > 1e-6) {
    console.warn(`[legacy-clip] ${name} has rotation, skip`);
    return;
  }
  const t = node.getTranslation();
  const s = node.getScale();
  const el = new Float32Array(3);
  let total = 0;
  for (const prim of node.getMesh().listPrimitives()) {
    const mat = prim.getMaterial()?.getName?.() || "";
    if (materials && !materials.includes(mat)) continue;
    const pos = prim.getAttribute("POSITION");
    const idx = prim.getIndices();
    if (!pos || !idx) continue;
    const a = idx.getArray();
    const keep = [];
    let removed = 0;
    for (let i = 0; i < a.length; i += 3) {
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < 3; k++) {
        pos.getElement(a[i + k], el);
        cx += t[0] + el[0] * s[0];
        cy += t[1] + el[1] * s[1];
        cz += t[2] + el[2] * s[2];
      }
      cx /= 3; cy /= 3; cz /= 3;
      const drop = cx >= box[0] && cx <= box[1] && cy >= box[4] && cy <= box[5] && cz >= box[2] && cz <= box[3];
      if (drop) { removed++; continue; }
      keep.push(a[i], a[i + 1], a[i + 2]);
    }
    if (removed) {
      if (keep.length === 0) {
        node.getMesh().removePrimitive(prim);
        prim.dispose();
      } else {
        prim.setIndices(doc.createAccessor("clip-indices").setBuffer(idx.getBuffer()).setType("SCALAR").setArray(new a.constructor(keep)));
      }
      total += removed;
    }
  }
  console.log(`[legacy-clip] ${name}: removed ${total} tris`);
}

function trimLegacyZ(root, { node: name, worldZMax }) {
  const node = root.listNodes().find((n) => n.getName() === name);
  if (!node) {
    console.warn(`[legacy-edit] node not found: ${name}`);
    return;
  }
  const rot = node.getRotation();
  if (Math.abs(rot[0]) + Math.abs(rot[1]) + Math.abs(rot[2]) > 1e-6) {
    console.warn(`[legacy-edit] ${name} has rotation, skip`);
    return;
  }
  let pmin = Infinity, pmax = -Infinity;
  const mesh = node.getMesh();
  if (mesh) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const el = new Float32Array(3);
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, el);
        pmin = Math.min(pmin, el[2]);
        pmax = Math.max(pmax, el[2]);
      }
    }
  }
  if (!Number.isFinite(pmin) || pmax <= pmin) {
    console.warn(`[legacy-edit] ${name} no usable POSITION`);
    return;
  }
  const t = node.getTranslation();
  const s = node.getScale();
  const wMin = t[2] + s[2] * pmin;
  const wMax = t[2] + s[2] * pmax;
  if (worldZMax >= wMax) {
    console.log(`[legacy-edit] ${name} z=${wMin.toFixed(1)}..${wMax.toFixed(1)} already <= ${worldZMax}`);
    return;
  }
  const newSz = (s[2] * (worldZMax - wMin)) / (wMax - wMin);
  node.setTranslation([t[0], t[1], wMin - newSz * pmin]);
  node.setScale([s[0], s[1], newSz]);
  console.log(`[legacy-edit] ${name} z ${wMin.toFixed(1)}..${wMax.toFixed(1)} -> ${wMin.toFixed(1)}..${worldZMax} (scale.z ${s[2].toFixed(2)} -> ${newSz.toFixed(2)})`);
}

main().catch((e) => {
  console.error("[assemble] failed:", e);
  process.exitCode = 1;
});
