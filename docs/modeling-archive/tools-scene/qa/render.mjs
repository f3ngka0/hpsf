#!/usr/bin/env node
/**
 * 机位渲染：按 标注整理/标注对照表.csv（经 tools/regions.json 整理）的机位，
 * 在本地站点上用 Edge + Playwright 精确摆相机，同步 render 后导出 PNG。
 *
 * 用法（在 D:\code\sfhp 或任意目录）：
 *   node tools/scene/qa/render.mjs --region 校门 --out tools/scene/out/qa/校门/legacy
 *   node tools/scene/qa/render.mjs --region 校门 --out tools/scene/out/qa/校门/legacy ^
 *        --cal tools/scene/qa/calibration/gate.json
 *   node tools/scene/qa/render.mjs --region 中山图书馆 --out tools/scene/out/qa/中山图书馆/legacy --idx 0,4,7,11
 *
 * 关键约定：
 *   - yaw：0°=正北，顺时针；前向 = (sin(yaw), -cos(yaw))，camera.rotation.y = -yaw。
 *   - pitch：抬头为正，camera.rotation.x = pitch（rotation.order = "YXZ"）。
 *   - fov：three 的垂直视场（度）；aspect = 画幅宽/高。
 *   - h：眼高（米），相机 y = groundAt(x,z) + h。
 *
 * 相机标定文件（--cal）可省略。支持两种形态：
 *   { "defaults": { "h":1.65, "pitch":0, "fov":55, "longEdge":1600 },
 *     "shots": { "0": { "yaw":222.3, "pitch":5.5, "fov":50, "h":1.65,
 *                       "short":"gate_ext", "subject":"...", "groups":["gate-core"] } } }
 * 或 shots 为数组，每项带 idx / file。字段均可选，可覆盖 x/z/yaw/h/pitch/fov/aspect/
 * width/height/longEdge/short/subject/note/groups。
 * aspec 可写数值、[w,h]、"4:3"。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(HERE, "../../..");
const REGIONS = path.join(WORKSPACE, "tools/regions.json");

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      (out._ ??= []).push(a);
      continue;
    }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
if (!args.region) {
  console.error("缺少 --region（分类名，例如 校门 / 中山图书馆）");
  process.exit(2);
}
const REGION = args.region;
const OUT = path.resolve(WORKSPACE, args.out || path.join("tools/scene/out/qa", REGION, args.tag || "render"));
fs.mkdirSync(OUT, { recursive: true });

function readJpegSize(buf) {
  let off = 2;
  while (off + 9 < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if (marker === 0xd8 || marker === 0xd9) { off += 2; continue; }
    const len = buf.readUInt16BE(off + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: buf.readUInt16BE(off + 7), height: buf.readUInt16BE(off + 5) };
    }
    off += 2 + len;
  }
  throw new Error("无法读取 JPEG 尺寸");
}
function imageSize(file) {
  const buf = fs.readFileSync(file);
  if (buf[0] === 0xff && buf[1] === 0xd8) return readJpegSize(buf);
  if (buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  throw new Error(`仅支持 JPEG/PNG，无法识读 ${file}`);
}
function aspectOf(v, fallback) {
  if (v == null) return fallback;
  if (Array.isArray(v)) return v[1] ? v[0] / v[1] : fallback;
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    if (v.includes(":")) {
      const [a, b] = v.split(":").map(Number);
      return b ? a / b : fallback;
    }
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }
  if (typeof v === "object") return (v.w ?? v.width) && (v.h ?? v.height) ? (v.w ?? v.width) / (v.h ?? v.height) : fallback;
  return fallback;
}
function normName(s) {
  return String(s || "").toLowerCase().replace(/\.jpeg|\.jpg|\.png/g, "").replace(/[^a-z0-9\u4e00-\u9fff]+/g, "");
}
function sanitizeShort(s) {
  const r = String(s || "shot").replace(/[\\/:*?"<>|\s]+/g, "_").replace(/_+/g, "_").slice(0, 18);
  return r.replace(/^_|_$/g, "") || "shot";
}

const regions = JSON.parse(fs.readFileSync(REGIONS, "utf8"));
const photos = regions[REGION];
if (!photos) {
  console.error(`tools/regions.json 中没有分类 ${REGION}`);
  process.exit(2);
}

// ---------- 载入相机标定 ----------
let calFile = args.cal ? path.resolve(WORKSPACE, args.cal) : null;
if (!calFile) {
  const fallback = path.join(HERE, "calibration", `${REGION}.json`);
  if (fs.existsSync(fallback)) calFile = fallback;
}
let calDefaults = { h: 1.65, pitch: 0, fov: 55, longEdge: Number(args.longEdge) || 1600 };
const calShots = new Map();
if (calFile) {
  if (!fs.existsSync(calFile)) throw new Error(`--cal 不存在：${calFile}`);
  const raw = JSON.parse(fs.readFileSync(calFile, "utf8"));
  if (raw.defaults) calDefaults = { ...calDefaults, ...raw.defaults };
  let shots = raw.shots ?? raw.cameras ?? null;
  if (Array.isArray(shots)) {
    for (const s of shots) calShots.set(String(s.idx ?? s.index), s);
  } else if (shots && typeof shots === "object") {
    const byFile = new Map(photos.map((p, i) => [normName(p.file), i]));
    for (const [k, v] of Object.entries(shots)) {
      let idx = Number(k);
      if (!Number.isInteger(idx)) idx = byFile.get(normName(k));
      if (Number.isInteger(idx)) calShots.set(String(idx), { idx, ...v });
    }
  }
  console.log(`[cal] ${calFile} → ${calShots.size} 张覆盖，defaults=${JSON.stringify(calDefaults)}`);
}

// ---------- 选片 ----------
const idxFilter = new Set(
  String(args.idx ?? "")
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isInteger(n)),
);
let selected = photos.map((entry, idx) => ({ entry, idx }));
if (idxFilter.size) selected = selected.filter((s) => idxFilter.has(s.idx));
selected = selected.filter((s) => s.entry.cam && Number.isFinite(s.entry.cam.x) && Number.isFinite(s.entry.cam.z));
if (args.limit) selected = selected.slice(0, Number(args.limit));
if (!selected.length) {
  console.error("没有匹配到有 机位 的照片");
  process.exit(2);
}

const shots = selected.map(({ entry, idx }, order) => {
  const c = calShots.get(String(idx)) || {};
  const src = path.isAbsolute(entry.path) ? entry.path : path.resolve(WORKSPACE, entry.path);
  const size = imageSize(src);
  const aspect = aspectOf(c.aspect, size.width / size.height);
  const longEdge = Number(c.longEdge ?? calDefaults.longEdge) || 1600;
  let w, hgt, renderAspect;
  if (c.w && c.hgt) {
    w = Number(c.w);
    hgt = Number(c.hgt);
    renderAspect = w / hgt;
  } else if (c.width && c.height) {
    w = Number(c.width);
    hgt = Number(c.height);
    renderAspect = w / hgt;
  } else if (c.frame && Array.isArray(c.frame)) {
    [w, hgt] = c.frame;
    renderAspect = w / hgt;
  } else {
    w = aspect >= 1 ? longEdge : Math.round(longEdge * aspect);
    hgt = aspect >= 1 ? Math.round(longEdge / aspect) : longEdge;
    renderAspect = w / hgt;
  }
  return {
    order,
    idx,
    file: entry.file,
    photo: src,
    photoRel: path.relative(WORKSPACE, src).replace(/\\/g, "/"),
    sourceSize: size,
    subject: c.subject || entry.subject || "",
    note: c.note ?? entry.note ?? "",
    groups: c.groups || (c.group ? [c.group] : []),
    calSource: calShots.has(String(idx)) ? path.relative(WORKSPACE, calFile).replace(/\\/g, "/") : "default",
    short: sanitizeShort(c.short || entry.subject || String(idx)),
    cam: {
      x: Number(c.x ?? entry.cam.x),
      z: Number(c.z ?? entry.cam.z),
      yaw: Number(c.yaw ?? entry.cam.yaw),
      h: Number(c.h ?? calDefaults.h),
      pitch: Number(c.pitch ?? calDefaults.pitch),
      fov: Number(c.fov ?? calDefaults.fov),
    },
    render: { width: w, height: hgt, aspect: renderAspect },
    groundY: null,
  };
});

// ---------- 站点（复用 8123 / 必要时自起 8124） ----------
async function siteUp(url) {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(t);
    return r.ok;
  } catch { return false; }
}
let siteUrl = args.url || null;
let serverChild = null;
if (!siteUrl) {
  for (const port of [Number(args.port) || 8123, 8124]) {
    const candidate = `http://127.0.0.1:${port}/index.html`;
    if (await siteUp(candidate)) { siteUrl = candidate; break; }
  }
}
if (!siteUrl) {
  const port = Number(args.port) || 8124;
  const py = process.platform === "win32" ? "python" : "python3";
  serverChild = spawn(py, ["-m", "http.server", String(port), "--bind", "127.0.0.1"], {
    cwd: WORKSPACE, stdio: "ignore", windowsHide: true,
  });
  siteUrl = `http://127.0.0.1:${port}/index.html`;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && !(await siteUp(siteUrl))) await new Promise((r) => setTimeout(r, 400));
  if (!(await siteUp(siteUrl))) throw new Error(`无法启动本地站点 ${siteUrl}`);
  console.log(`[site] 自启 ${py} -m http.server ${port}`);
}
console.log(`[site] ${siteUrl}`);

async function shutdown() {
  if (serverChild) {
    try { serverChild.kill(); } catch {}
    serverChild = null;
  }
}

// ---------- 渲染 ----------
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--disable-web-security"],
});
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
page.on("console", (m) => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 300)); });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));

const MODEL = args.model ? path.resolve(WORKSPACE, args.model) : null;
if (MODEL) {
  if (!fs.existsSync(MODEL)) throw new Error(`--model 不存在：${MODEL}`);
  const wrapper = fs.readFileSync(MODEL);
  await page.route("**/models/campus.glb.gz.js*", (route) =>
    route.fulfill({ status: 200, contentType: "application/javascript; charset=utf-8", body: wrapper }),
  );
  await page.route("**/models/campus.glb.js*", (route) => route.fulfill({ status: 404, body: "" }));
  console.log(`[model] 拦截并注入 ${path.relative(WORKSPACE, MODEL)} (${(wrapper.length / 1048576).toFixed(1)}MB)`);
}

try {
  await page.goto(siteUrl, { waitUntil: "domcontentloaded", timeout: 150000 });
  await page.waitForFunction(() => window.__CAMPUS__?.ready === true, null, { timeout: 180000 });
  console.log("[scene] ready");

  await page.evaluate(async (timeOfDay) => {
    const w = window.__HEPU_SCENE__?.world;
    if (!w) throw new Error("window.__HEPU_SCENE__.world 不存在");
    try { w.setTime?.(timeOfDay); } catch {}
    // 隐藏全部非画布 UI / loader / 雷达 / 标签 / 浮层
    const canvas = w.renderer.domElement;
    const keep = new Set();
    let p = canvas;
    while (p) { keep.add(p); p = p.parentElement; }
    for (const el of document.querySelectorAll("body *")) {
      if (keep.has(el)) continue;
      el.style.visibility = "hidden";
    }
    for (const el of document.querySelectorAll("#loader,.pop-panel,.radar-shell,.scene-labels,.world-pin,.key-hint,.labels,#ui")) {
      el.style.display = "none";
      el.style.visibility = "hidden";
    }
    document.body.style.background = "#e8eee7";
    // 等纹理/道具异步加载，并停掉快门前的最后一帧动画
    await new Promise((r) => setTimeout(r, 350));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, String(args.time || "day"));

  // 预热：引擎的相机控制器会在动画帧里覆写 camera 姿态。所有拍摄必须在
  // 同一个 JS 任务内完成（设置→render→toDataURL），中间不能 await RAF。
  await page.evaluate(async () => {
    const w = window.__HEPU_SCENE__?.world;
    const r = w.renderer, sc = w.scene, cam = w.camera;
    try { w.setTime?.("day"); } catch {}
    r.setPixelRatio(1);
    r.render(sc, cam);
    await new Promise((r2) => requestAnimationFrame(() => requestAnimationFrame(r2)));
    r.render(sc, cam);
  });

  const manifestShots = [];
  for (const s of shots) {
    const data = await page.evaluate(async (s) => {
      const w = window.__HEPU_SCENE__?.world;
      if (!w) throw new Error("world 不存在");
      const cam = w.camera;
      const r = w.renderer, sc = w.scene;
      const yaw = (s.cam.yaw * Math.PI) / 180;
      const pitch = (s.cam.pitch * Math.PI) / 180;
      let baseY = 0;
      try { if (typeof w.groundAt === "function") baseY = Number(w.groundAt(s.cam.x, s.cam.z)) || 0; } catch {}
      cam.fov = s.cam.fov;
      cam.aspect = s.render.aspect;
      cam.position.set(s.cam.x, baseY + s.cam.h, s.cam.z);
      cam.rotation.order = "YXZ";
      cam.rotation.set(pitch, -yaw, 0);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      r.setPixelRatio(1);
      r.setSize(s.render.width, s.render.height, false);
      r.render(sc, cam);
      return { png: r.domElement.toDataURL("image/png"), baseY, drawW: r.domElement.width, drawH: r.domElement.height };
    }, s);
    s.groundY = data.baseY;
    const img = Buffer.from(data.png.split(",")[1], "base64");
    const renderName = `${s.idx}_${s.short}.png`;
    const renderPath = path.join(OUT, renderName);
    fs.writeFileSync(renderPath, img);
    const rec = {
      idx: s.idx,
      order: s.order,
      file: s.file,
      photo: s.photoRel,
      photoAbs: s.photo,
      photoSize: s.sourceSize,
      render: renderName,
      renderAbs: renderPath,
      renderSize: { width: data.drawW, height: data.drawH },
      cam: { ...s.cam, yawFix: false },
      aspect: s.render.aspect,
      longEdge: Math.max(s.render.width, s.render.height),
      calSource: s.calSource,
      groundY: data.baseY,
      subject: s.subject,
      groups: s.groups,
      note: s.note,
      scene: args.tag || "legacy",
      timeOfDay: String(args.time || "day"),
    };
    manifestShots.push(rec);
    console.log(`[render] ${String(s.idx).padStart(2)} ${s.short} ${data.drawW}x${data.drawH} ${(img.length / 1024).toFixed(0)}KB`);
  }

  const manifest = {
    schema: "sfhp-qa-render/1",
    generatedAt: new Date().toISOString(),
    region: REGION,
    scene: args.tag || "legacy",
    model: MODEL ? path.relative(WORKSPACE, MODEL).replace(/\\/g, "/") : null,
    siteUrl,
    out: path.relative(WORKSPACE, OUT).replace(/\\/g, "/"),
    calFile: calFile ? path.relative(WORKSPACE, calFile).replace(/\\/g, "/") : null,
    defaults: calDefaults,
    count: manifestShots.length,
    shots: manifestShots,
  };
  fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`[done] ${manifestShots.length} 张 → ${path.relative(WORKSPACE, OUT)}/manifest.json`);
} finally {
  await browser.close().catch(() => {});
  await shutdown();
}
