#!/usr/bin/env node
/**
 * 几何穿模/陷地/悬空近似检查（Box3）。
 *
 * 背景：legacy GLB 按材质合并（489 个 mesh，很多 mesh 跨全校区），
 * 无法逐 prop/建筑做精确相交；本脚本输出：
 *   - 场景 mesh/bbox 统计与可判定性（applicable）
 *   - 相机是否落在某个 mesh 包围盒内（最先能证明的一类穿模）
 *   - 独立小 mesh 的 bbox.min.y 与 groundAt 的高差（陷地/悬空候选）
 *   - 建筑体（bbox 大且高）与道具体（bbox 小且矮）的 bbox 相交候选
 * 新几何若按节点拆分，同一脚本可直接复用。
 *
 * 用法：node tools/scene/qa/geometry-checks.mjs --out tools/scene/out/qa/校门/legacy
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(HERE, "../../..");
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { (out._ ??= []).push(a); continue; }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else { out[key] = next; i++; }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const OUT = path.resolve(WORKSPACE, args.out || "");
if (!args.out || !fs.existsSync(path.join(OUT, "manifest.json"))) {
  console.error("用法：geometry-checks.mjs --out <render.mjs 输出目录>");
  process.exit(2);
}
const manifest = JSON.parse(fs.readFileSync(path.join(OUT, "manifest.json"), "utf8"));

async function siteUp(url) {
  try { const c = new AbortController(); const t = setTimeout(() => c.abort(), 2500); const r = await fetch(url, { signal: c.signal }); clearTimeout(t); return r.ok; } catch { return false; }
}
let siteUrl = null;
for (const port of [Number(args.port) || 8123, 8124]) if (!siteUrl && await siteUp(`http://127.0.0.1:${port}/index.html`)) siteUrl = `http://127.0.0.1:${port}/index.html`;
let serverChild = null;
if (!siteUrl) {
  // 与 render.mjs 相同：站点没起就自己起一个 8124 静态服务，避免 QA 链因缺服务器中断。
  const port = Number(args.port) || 8124;
  serverChild = spawn(process.execPath, ["tools/scene/qa/serve.mjs", String(port)], {
    cwd: WORKSPACE, stdio: "ignore", windowsHide: true,
  });
  siteUrl = `http://127.0.0.1:${port}/index.html`;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && !(await siteUp(siteUrl))) await new Promise((r) => setTimeout(r, 400));
  if (!(await siteUp(siteUrl))) throw new Error(`无法启动本地站点 ${siteUrl}`);
  console.log(`[site] 自启 serve.mjs ${port}`);
}

const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
try {
  const MODEL = args.model ? path.resolve(WORKSPACE, args.model) : null;
  if (MODEL) {
    if (!fs.existsSync(MODEL)) throw new Error(`--model 不存在：${MODEL}`);
    const wrapper = fs.readFileSync(MODEL);
    await page.route("**/models/campus.glb.gz.js*", (route) =>
      route.fulfill({ status: 200, contentType: "application/javascript; charset=utf-8", body: wrapper }),
    );
    await page.route("**/models/campus.glb.js*", (route) => route.fulfill({ status: 404, body: "" }));
    console.log(`[model] 拦截并注入 ${path.relative(WORKSPACE, MODEL)}`);
  }
  await page.goto(siteUrl, { waitUntil: "domcontentloaded", timeout: 150000 });
  await page.waitForFunction(() => window.__CAMPUS__?.ready === true, null, { timeout: 180000 });
  const data = await page.evaluate((cameras) => {
    const w = window.__HEPU_SCENE__.world;
    const meshes = [];
    w.scene.updateMatrixWorld(true);
    w.scene.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      const span = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
      meshes.push({
        material: o.material?.name || "",
        min: [b.min.x, b.min.y, b.min.z].map((v) => +v.toFixed(2)),
        max: [b.max.x, b.max.y, b.max.z].map((v) => +v.toFixed(2)),
        span: span.map((v) => +v.toFixed(1)),
        center: [+((b.min.x + b.max.x) / 2).toFixed(1), +((b.min.z + b.max.z) / 2).toFixed(1)],
      });
    });
    const merged = meshes.filter((m) => Math.max(m.span[0], m.span[2]) > 60).length;
    const separate = meshes.filter((m) => Math.max(m.span[0], m.span[2]) <= 60);
    const cameraCollisions = [];
    for (const s of cameras) {
      const y = 1.65;
      const hits = meshes.filter((m) =>
        Math.max(m.span[0], m.span[2]) <= 60 &&
        s.cam.x >= m.min[0] - 0.05 && s.cam.x <= m.max[0] + 0.05 &&
        s.cam.z >= m.min[2] - 0.05 && s.cam.z <= m.max[2] + 0.05 &&
        y >= m.min[1] - 0.05 && y <= m.max[1] + 0.05 &&
        m.span[1] > 4 &&
        (m.span[0] * m.span[2] * m.span[1]) > 2
      );
      if (hits.length) {
        cameraCollisions.push({
          idx: s.idx,
          subject: s.subject || "",
          at: [s.cam.x, s.cam.z],
          hits: hits.slice(0, 8).map((m) => ({ material: m.material, min: m.min, max: m.max, span: m.span })),
        });
      }
    }
    // 独立小体的陷地/悬空：footprint<400m²、高>0.3，用中心点 groundAt
    const sunk = [], floating = [];
    for (const m of separate) {
      if (!(m.span[0] > 0.2 && m.span[2] > 0.2)) continue;
      if (m.span[0] * m.span[2] > 400) continue;
      let g = 0;
      try { g = Number(w.groundAt?.(m.center[0], m.center[1])) || 0; } catch {}
      const d = m.min[1] - g;
      if (d < -0.45) sunk.push({ material: m.material, at: m.center, minY: m.min[1], ground: g, delta: +d.toFixed(2), span: m.span });
      else if (d > 0.6 && m.span[1] < 4) floating.push({ material: m.material, at: m.center, minY: m.min[1], ground: g, delta: +d.toFixed(2), span: m.span });
    }
    // 建筑-道具 bbox 相交候选：仅对未合并的、体积较大的体
    const buildings = separate.filter((m) => m.span[1] > 5 && m.span[0] > 6 && m.span[2] > 6);
    const props = separate.filter((m) => m.span[1] <= 6 && m.span[0] <= 6 && m.span[2] <= 6 && m.span[0] * m.span[2] > 0.5);
    const overlaps = [];
    for (const b of buildings) for (const p of props) {
      const ox = Math.min(b.max[0], p.max[0]) - Math.max(b.min[0], p.min[0]);
      const oy = Math.min(b.max[1], p.max[1]) - Math.max(b.min[1], p.min[1]);
      const oz = Math.min(b.max[2], p.max[2]) - Math.max(b.min[2], p.min[2]);
      if (ox > 0.3 && oy > 0.3 && oz > 0.3) {
        overlaps.push({ building: b.material, prop: p.material, at: p.center, overlap: [+ox.toFixed(2), +oy.toFixed(2), +oz.toFixed(2)] });
      }
    }
    return {
      meshCount: meshes.length,
      mergedMeshes: merged,
      separateMeshes: separate.length,
      cameraCollisions,
      sunk: sunk.sort((a, b) => a.delta - b.delta).slice(0, 30),
      floating: floating.sort((a, b) => b.delta - a.delta).slice(0, 30),
      overlaps: overlaps.slice(0, 30),
      groundSample: [[154.75, -75], [154.75, -77.5], [169.73, -79.11]].map(([x, z]) => ({ x, z, y: w.groundAt?.(x, z) ?? null })),
    };
  }, manifest.shots);

  const applicable = data.mergedMeshes / Math.max(1, data.meshCount) < 0.25;
  const out = {
    schema: "sfhp-geometry-checks/1",
    generatedAt: new Date().toISOString(),
    sourceManifest: path.relative(WORKSPACE, path.join(OUT, "manifest.json")).replace(/\\/g, "/"),
    method: "Box3 包围盒近似；相机落入 mesh bbox 检测；独立小体 groundAt 高差；建筑/道具 bbox 相交。",
    applicable,
    applicability: applicable
      ? "网格按节点/道具拆分，可用于道具-建筑-地面穿模初筛。"
      : `legacy 场景按材质合并网格：${data.mergedMeshes}/${data.meshCount} 个 mesh 的 X/Z 跨度 >60m，逐 prop/建筑相交不可判定；仅相机包围盒碰撞与独立小体高差可参考。新几何按节点拆分后重跑本脚本即可。`,
    meshCount: data.meshCount,
    mergedMeshes: data.mergedMeshes,
    cameraCollisions: data.cameraCollisions,
    sunk: data.sunk,
    floating: data.floating,
    overlaps: data.overlaps,
    groundSample: data.groundSample,
  };
  fs.writeFileSync(path.join(OUT, "geometry-checks.json"), JSON.stringify(out, null, 2));
  console.log(`[geometry] meshes=${data.meshCount} merged=${data.mergedMeshes} cameraCollisions=${data.cameraCollisions.length} sunk=${data.sunk.length} floating=${data.floating.length} overlaps=${data.overlaps.length}`);
  console.log(`[geometry] ${out.applicability}`);
} finally {
  await browser.close().catch(() => {});
  if (serverChild) { try { serverChild.kill(); } catch {} }
}
