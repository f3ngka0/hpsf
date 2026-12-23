#!/usr/bin/env node
/**
 * 同机位微抖动的 z-fighting / 闪烁检测。
 *
 * 做法：
 *   1. 对 render.mjs 的每个机位，沿相机右方向偏移 -1cm / +1cm（总 2cm）各渲染一帧；
 *   2. 两帧逐像素求通道绝对差，8px 网格统计变化密度，聚出“差异集中区”；
 *   3. 输出 <idx>_zfight.jpg（原渲染 + 红色热点 + 编号框）与 zfight.json。
 *
 * 这是启发式初筛：边缘 1px 位移也会产生差值，热点需人眼再确认；
 * 真正的 z-fighting 常见于贴花/瓷砖/路缘/玻璃等共面几何，呈椒盐状高频差。
 *
 * 用法：
 *   node tools/scene/qa/zfight.mjs --out tools/scene/out/qa/校门/legacy
 *   node tools/scene/qa/zfight.mjs --out ... --only 1,3,7 --mm 20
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
  console.error("用法：zfight.mjs --out <render.mjs 输出目录>");
  process.exit(2);
}
const manifest = JSON.parse(fs.readFileSync(path.join(OUT, "manifest.json"), "utf8"));
const JITTER_MM = Number(args.mm) || 10; // 每侧 1cm → 总 2cm
const only = new Set(String(args.only ?? args.idx ?? "").split(/[,，\s]+/).filter(Boolean).map(Number));
const shots = manifest.shots.filter((s) => !only.size || only.has(s.idx)).sort((a, b) => a.idx - b.idx);
const ZDIR = path.join(OUT, "zfight");
fs.mkdirSync(ZDIR, { recursive: true });

async function siteUp(url) {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(url, { signal: ctl.signal }); clearTimeout(t); return r.ok;
  } catch { return false; }
}
let siteUrl = args.url || null;
for (const port of [Number(args.port) || 8123, 8124]) {
  if (siteUrl) break;
  if (await siteUp(`http://127.0.0.1:${port}/index.html`)) siteUrl = `http://127.0.0.1:${port}/index.html`;
}
let serverChild = null;
if (!siteUrl) {
  // 与 render.mjs 相同：站点没起就自己起一个 8124 静态服务
  const port = Number(args.port) || 8124;
  serverChild = spawn(process.execPath, ["tools/scene/qa/serve.mjs", String(port)], {
    cwd: WORKSPACE, stdio: "ignore", windowsHide: true,
  });
  siteUrl = `http://127.0.0.1:${port}/index.html`;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && !(await siteUp(siteUrl))) await new Promise((r) => setTimeout(r, 400));
  if (!(await siteUp(siteUrl))) throw new Error(`本地站点不可用 ${siteUrl}`);
  console.log(`[site] 自启 serve.mjs ${port}`);
}

const browser = await chromium.launch({
  channel: "msedge", headless: true,
  args: ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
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
const results = {};
try {
  await page.goto(siteUrl, { waitUntil: "domcontentloaded", timeout: 150000 });
  await page.waitForFunction(() => window.__CAMPUS__?.ready === true, null, { timeout: 180000 });
  await page.evaluate(async () => {
    const w = window.__HEPU_SCENE__.world;
    try { w.setTime?.("day"); } catch {}
    const canvas = w.renderer.domElement;
    const keep = new Set(); let p = canvas;
    while (p) { keep.add(p); p = p.parentElement; }
    for (const el of document.querySelectorAll("body *")) if (!keep.has(el)) el.style.visibility = "hidden";
    document.body.style.background = "#e8eee7";
    await new Promise((r) => setTimeout(r, 300));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });

  for (const s of shots) {
    const pair = await page.evaluate(({ s, jitterM }) => {
      const w = window.__HEPU_SCENE__.world;
      const cam = w.camera, r = w.renderer, sc = w.scene;
      const yaw = (s.cam.yaw * Math.PI) / 180;
      const pitch = (s.cam.pitch * Math.PI) / 180;
      const right = { x: Math.cos(yaw), z: Math.sin(yaw) };
      let baseY = 0;
      try { baseY = Number(w.groundAt?.(s.cam.x, s.cam.z)) || 0; } catch {}
      r.setPixelRatio(1);
      r.setSize(s.renderSize.width, s.renderSize.height, false);
      const make = (sign) => {
        cam.fov = s.cam.fov;
        cam.aspect = s.renderSize.width / s.renderSize.height;
        cam.position.set(s.cam.x + sign * right.x * jitterM, baseY + s.cam.h, s.cam.z + sign * right.z * jitterM);
        cam.rotation.order = "YXZ";
        cam.rotation.set(pitch, -yaw, 0);
        cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
        r.render(sc, cam);
        return r.domElement.toDataURL("image/png");
      };
      return { a: make(-1), b: make(1) };
    }, { s, jitterM: JITTER_MM / 1000 });
    const aBuf = Buffer.from(pair.a.split(",")[1], "base64");
    const bBuf = Buffer.from(pair.b.split(",")[1], "base64");
    fs.writeFileSync(path.join(ZDIR, `${s.idx}_a.png`), aBuf);
    fs.writeFileSync(path.join(ZDIR, `${s.idx}_b.png`), bBuf);

    // 像素差 + 聚类 + 热点图（在浏览器里完成）
    const analysis = await page.evaluate(async ({ a64, b64, idx }) => {
      const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
      const [ia, ib] = await Promise.all([load("data:image/png;base64," + a64), load("data:image/png;base64," + b64)]);
      const W = ia.naturalWidth, H = ia.naturalHeight;
      const draw = (img) => {
        const c = document.createElement("canvas"); c.width = W; c.height = H;
        const x = c.getContext("2d"); x.drawImage(img, 0, 0); return { c, x };
      };
      const A = draw(ia), B = draw(ib);
      const da = A.x.getImageData(0, 0, W, H).data;
      const db = B.x.getImageData(0, 0, W, H).data;
      const cell = 8, gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
      const changed = new Uint32Array(gw * gh), total = new Uint32Array(gw * gh);
      const mask = new Uint8Array(W * H);
      const TH = 18;
      let changedAll = 0;
      for (let y = 0; y < H; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          const i = (row + x) * 4;
          const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
          const ci = Math.floor(y / cell) * gw + Math.floor(x / cell);
          total[ci]++;
          if (d > TH) { changed[ci]++; changedAll++; mask[row + x] = 1; }
        }
      }
      const marked = new Uint8Array(gw * gh);
      for (let i = 0; i < gw * gh; i++) if (total[i] && changed[i] / total[i] > 0.30 && changed[i] >= 8) marked[i] = 1;
      const visited = new Uint8Array(gw * gh);
      const clusters = [];
      const q = [];
      for (let i = 0; i < gw * gh; i++) {
        if (!marked[i] || visited[i]) continue;
        q.length = 0; q.push(i); visited[i] = 1;
        const cells = [];
        while (q.length) {
          const cur = q.pop(); cells.push(cur);
          const cx = cur % gw, cy = Math.floor(cur / gw);
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
            const ni = ny * gw + nx;
            if (marked[ni] && !visited[ni]) { visited[ni] = 1; q.push(ni); }
          }
        }
        let minx = 1e9, miny = 1e9, maxx = -1, maxy = -1, cc = 0, tt = 0;
        for (const ci of cells) {
          const cx = ci % gw, cy = Math.floor(ci / gw);
          minx = Math.min(minx, cx); miny = Math.min(miny, cy); maxx = Math.max(maxx, cx); maxy = Math.max(maxy, cy);
          cc += changed[ci]; tt += total[ci];
        }
        const bx = minx * cell, by = miny * cell;
        const bw = Math.min((maxx + 1) * cell, W) - bx, bh = Math.min((maxy + 1) * cell, H) - by;
        let edge = 0, flat = 0;
        for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
          const i = (y * W + x) * 4;
          const ga = Math.abs(da[i] - da[i + 4]) + Math.abs(da[i + 1] - da[i + 5]);
          if (ga > 45) edge++; else flat++;
        }
        if (bw * bh >= 36 && cc >= 30) clusters.push({
          box: [bx / W, by / H, bw / W, bh / H],
          changedPixels: cc, area: bw * bh, meanFill: +(cc / (bw * bh)).toFixed(3),
          kind: edge > flat * 0.9 ? "edge-shift" : "flat-shift",
          score: +(Math.sqrt(cc) * (cc / (bw * bh))).toFixed(2),
        });
      }
      clusters.sort((p, q) => q.score - p.score);
      const keep = clusters.slice(0, 6);
      // 热点图
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const x = c.getContext("2d");
      x.drawImage(ia, 0, 0);
      const im = x.getImageData(0, 0, W, H); const px = im.data;
      for (let p2 = 0; p2 < W * H; p2++) {
        if (!mask[p2]) continue;
        px[p2 * 4] = Math.min(255, px[p2 * 4] * 0.35 + 255 * 0.65);
        px[p2 * 4 + 1] = px[p2 * 4 + 1] * 0.5;
        px[p2 * 4 + 2] = px[p2 * 4 + 2] * 0.5;
      }
      x.putImageData(im, 0, 0);
      x.lineWidth = Math.max(2, Math.round(W / 700));
      x.font = `${Math.max(14, Math.round(W / 80))}px "Microsoft YaHei", sans-serif`;
      keep.forEach((cl, i2) => {
        const [bx, by, bw, bh] = cl.box;
        x.strokeStyle = "#ff2d2d"; x.strokeRect(bx * W, by * H, bw * W, bh * H);
        x.fillStyle = "rgba(255,45,45,.85)";
        const label = `#${i2 + 1} ${cl.kind === "flat-shift" ? "疑似 z-fight" : "边缘抖动"}`;
        const tw = x.measureText(label).width + 10;
        x.fillRect(bx * W, Math.max(0, by * H - 24), tw, 24);
        x.fillStyle = "#fff"; x.fillText(label, bx * W + 5, Math.max(16, by * H - 7));
      });
      // 标题
      x.fillStyle = "rgba(0,0,0,.62)"; x.fillRect(0, H - 34, W, 34);
      x.fillStyle = "#fff"; x.font = `${Math.max(14, Math.round(W / 90))}px "Microsoft YaHei", sans-serif`;
      x.fillText(`[${idx}] 同机位 ±${Math.round(10)}mm 抖动 · 变化像素 ${((changedAll / (W * H)) * 100).toFixed(2)}% · 热点块 ${keep.length}`, 12, H - 11);
      return { clusters: keep, changedRatio: +(changedAll / (W * H)).toFixed(4), width: W, height: H, jpeg: c.toDataURL("image/jpeg", 0.86) };
    }, { a64: pair.a.split(",")[1], b64: pair.b.split(",")[1], idx: s.idx });

    fs.writeFileSync(path.join(OUT, `${s.idx}_zfight.jpg`), Buffer.from(analysis.jpeg.split(",")[1], "base64"));
    results[String(s.idx)] = {
      idx: s.idx,
      jitterMm: JITTER_MM * 2,
      changedRatio: analysis.changedRatio,
      hotspots: analysis.clusters,
      image: `${s.idx}_zfight.jpg`,
      frames: [`zfight/${s.idx}_a.png`, `zfight/${s.idx}_b.png`],
      method: "沿相机右向 ±1cm 共 2cm 位移；8px 网格变化密度>30% 聚类；红色=变化像素，框=疑似热点。",
    };
    console.log(`[zfight] ${String(s.idx).padStart(2)} changed=${(analysis.changedRatio * 100).toFixed(2)}% hotspots=${analysis.clusters.length}`);
  }

  const out = {
    schema: "sfhp-qaflicker/1",
    generatedAt: new Date().toISOString(),
    sourceManifest: path.relative(WORKSPACE, path.join(OUT, "manifest.json")).replace(/\\/g, "/"),
    jitterMmTotal: JITTER_MM * 2,
    threshold: 18,
    shots: results,
  };
  fs.writeFileSync(path.join(OUT, "zfight.json"), JSON.stringify(out, null, 2));
  console.log(`[done] zfight.json (${Object.keys(results).length} 张)`);
} finally {
  await browser.close().catch(() => {});
  if (serverChild) { try { serverChild.kill(); } catch {} }
}
