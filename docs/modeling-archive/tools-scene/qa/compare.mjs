#!/usr/bin/env node
/**
 * 实拍 ↔ 渲染对照图：读取 render.mjs 的 manifest.json，生成
 *   <idx>_compare.jpg   （左实拍 / 右渲染，同高，顶部机位与标定，底部差异说明）
 *   report.json         （idx, photo, render, verdict, differences[], calibrationNeeded + 分组/数据问题）
 *   contact.jpg         （全部对照图拼版，供快速复核）
 *   index.html          （目录页）
 *
 * 用法：
 *   node tools/scene/qa/compare.mjs --out tools/scene/out/qa/校门/legacy
 *   node tools/scene/qa/compare.mjs --out ... --findings tools/scene/qa/findings/校门.legacy.json
 *   node tools/scene/qa/compare.mjs --out ... --only 1,7,9
 *
 * 差异/判定来自人工复核 findings JSON（结构见 tools/scene/qa/findings/校门.legacy.json）：
 * { "region":"校门","scene":"legacy","shots":{ "0": {
 *     "subject":"...","groups":["gate-core"],"verdict":"fail",
 *     "differences":["具体差异 1","具体差异 2"],
 *     "calibrationNeeded":{"needed":true,"fields":["yaw","fov"],"reason":"...","applied":{...}},
 *     "dataIssues":["分类错位：..."], "note":"..." } } }
 */
import fs from "node:fs";
import path from "node:path";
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
if (!args.out || !fs.existsSync(OUT)) {
  console.error("用法：compare.mjs --out <render.mjs 输出目录> [--findings xx.json]");
  process.exit(2);
}
const manifestPath = path.join(OUT, "manifest.json");
if (!fs.existsSync(manifestPath)) {
  console.error(`找不到 ${manifestPath}，请先运行 render.mjs`);
  process.exit(2);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const REGION = manifest.region;
const SCENE = manifest.scene || "legacy";
const TARGET_H = Number(args.height) || 880;
const VERDICT_COLOR = { pass: "#2f7d4f", partial: "#b5761c", fail: "#b33a32" };
const VERDICT_LABEL = { pass: "PASS", partial: "PARTIAL", fail: "FAIL" };

let findingsPath = args.findings ? path.resolve(WORKSPACE, args.findings) : path.join(OUT, "findings.json");
if (!fs.existsSync(findingsPath)) {
  const guess = path.join(HERE, "findings", `${REGION}.${SCENE}.json`);
  if (fs.existsSync(guess)) findingsPath = guess;
}
let findings = { shots: {} };
if (findingsPath && fs.existsSync(findingsPath)) {
  findings = JSON.parse(fs.readFileSync(findingsPath, "utf8"));
  console.log(`[findings] ${path.relative(WORKSPACE, findingsPath)}`);
} else {
  console.log("[findings] 缺省：未提供人工差异说明，verdict=partial");
}

const only = new Set(String(args.only ?? args.idx ?? "").split(/[,，\s]+/).filter(Boolean).map(Number));
const shots = manifest.shots
  .filter((s) => !only.size || only.has(s.idx))
  .sort((a, b) => a.idx - b.idx);

const CATEGORIES = ["建筑主体", "地面与铺装", "植物花池", "街道家具", "建筑附着物", "天空远景", "相机标定"];
function normalizeDifferences(f) {
  const raw = f.differencesByCategory ?? f.differences ?? {};
  const byCategory = {};
  for (const cat of CATEGORIES) byCategory[cat] = [];
  const flat = [];
  if (Array.isArray(raw)) {
    for (const t of raw.filter(Boolean)) byCategory["建筑主体"].push(String(t));
  } else if (raw && typeof raw === "object") {
    for (const [cat, arr] of Object.entries(raw)) {
      if (!Array.isArray(arr)) continue;
      const key = CATEGORIES.includes(cat) ? cat : "建筑主体";
      for (const t of arr.filter(Boolean)) byCategory[key].push(String(t));
    }
  }
  for (const cat of CATEGORIES) for (const t of byCategory[cat]) flat.push(`【${cat}】${t}`);
  return { byCategory, flat };
}

let zfight = null;
if (fs.existsSync(path.join(OUT, "zfight.json")) && !args.noZfight) {
  zfight = JSON.parse(fs.readFileSync(path.join(OUT, "zfight.json"), "utf8"));
  console.log("[zfight] 已读取 zfight.json");
}
let geometryChecks = null;
if (fs.existsSync(path.join(OUT, "geometry-checks.json")) && !args.noGeometry) {
  geometryChecks = JSON.parse(fs.readFileSync(path.join(OUT, "geometry-checks.json"), "utf8"));
  console.log("[geometry] 已读取 geometry-checks.json");
}

const DEFAULT_ENV_CROPS = [
  { label: "地面与铺装", rect: [0, 0.56, 1, 0.44] },
  { label: "植物与花池", rect: [0.55, 0.24, 0.45, 0.52] },
  { label: "街道家具/附着物", rect: [0, 0.2, 0.55, 0.55] },
];

function imageSize(file) {
  const buf = fs.readFileSync(file);
  if (buf[0] === 0xff && buf[1] === 0xd8) {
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
    throw new Error("JPEG 尺寸解析失败");
  }
  if (buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  throw new Error("仅支持 JPEG/PNG");
}
function base64Of(f) { return fs.readFileSync(f).toString("base64"); }
function mimeOf(f) { return f.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg"; }
function fmtNum(n) {
  if (n == null || !Number.isFinite(Number(n))) return "-";
  const v = Number(n);
  return Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : v.toFixed(1);
}

const shotsData = shots.map((s) => {
  const f = findings.shots?.[String(s.idx)] || findings.shots?.[s.idx] || {};
  const photoPath = s.photoAbs || path.resolve(WORKSPACE, s.photo);
  const renderPath = s.renderAbs || path.join(OUT, s.render);
  const photoSize = s.photoSize || imageSize(photoPath);
  const renderSize = s.renderSize || imageSize(renderPath);
  const verdict = ["pass", "partial", "fail"].includes(f.verdict) ? f.verdict : "partial";
  const { byCategory, flat } = normalizeDifferences(f);
  const differences = flat.length ? flat : ["（未提供人工差异说明）"];
  const calibrationNeeded = f.calibrationNeeded ?? { needed: false };
  const envCrops = Array.isArray(f.envCrops) && f.envCrops.length
    ? f.envCrops
    : DEFAULT_ENV_CROPS;
  const zf = zfight?.shots?.[String(s.idx)];
  const zfIssues = (zf?.hotspots || []).map((h, i2) => {
    const [bx, by, bw, bh] = h.box;
    const kind = h.kind === "flat-shift" ? "疑似 z-fighting/贴花共面" : "边缘位移热点";
    return `#${i2 + 1} ${kind} @ (${Math.round(bx * 100)}%,${Math.round(by * 100)}%) 范围 ${Math.round(bw * 100)}%x${Math.round(bh * 100)}% 变化 ${h.changedPixels}px`;
  });
  const issues = {
    clipping: (f.issues?.clipping) || [],
    zfight: zfIssues,
    floating: (f.issues?.floating) || [],
    missingProps: (f.issues?.missingProps) || [],
  };
  const camCollision = geometryChecks?.cameraCollisions?.find((c) => c.idx === s.idx);
  if (camCollision && geometryChecks?.applicable !== false) {
    const hitNames = camCollision.hits.map((h) => `${h.material || "无名"} ${h.span.join("×")}m`).join("；");
    issues.clipping.unshift(`Box3 检测：相机 (${camCollision.at[0]}, ${camCollision.at[1]}) 落在 ${hitNames} 的包围盒内（疑似穿模/遮挡）`);
  }
  return {
    idx: Number(s.idx),
    photo: s.photo,
    photoAbs: photoPath,
    render: s.render,
    renderAbs: renderPath,
    verdict,
    differences,
    differencesByCategory: byCategory,
    calibrationNeeded,
    issues,
    zfightCheck: zf
      ? { available: true, changedRatio: zf.changedRatio, hotspots: (zf.hotspots || []).length, image: zf.image, frames: zf.frames, jitterMm: zf.jitterMm }
      : { available: false },
    geometryCheck: camCollision
      ? {
          cameraInsideBBox: true,
          boxOnly: geometryChecks?.applicable === false,
          note: geometryChecks?.applicable === false
            ? "按材质合并网格的 Box3 仅提示构图遮挡，不能判定实际穿模"
            : "Box3 相机包围盒命中",
          hits: camCollision.hits,
        }
      : { cameraInsideBBox: false },
    envCrops,
    subject: f.subject || s.subject || "",
    groups: f.groups || s.groups || [],
    problemKinds: f.problemKinds || [],
    calSource: s.calSource,
    cam: s.cam,
    aspect: s.aspect,
    photoSize,
    renderSize,
    dataIssues: Array.isArray(f.dataIssues) ? f.dataIssues : [],
    note: f.note || "",
    compare: `${s.idx}_compare.jpg`,
    envCompare: `${s.idx}_env.jpg`,
  };
});

// ---------- 从静态页读图并做 2-up 对照 ----------
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
await page.goto("about:blank");

try {
  for (const d of shotsData) {
    const photoB64 = base64Of(d.photoAbs);
    const renderB64 = base64Of(d.renderAbs);
    const meta = {
      idx: d.idx, subject: d.subject, groups: d.groups, verdict: d.verdict,
      differences: d.differences, calibrationNeeded: d.calibrationNeeded,
      differencesByCategory: d.differencesByCategory,
      dataIssues: d.dataIssues, note: d.note,
      cam: d.cam, calSource: d.calSource, targetH: TARGET_H,
      photoSize: d.photoSize,
      renderSize: d.renderSize,
      envCrops: d.envCrops,
      issues: d.issues,
      photoAspect: d.photoSize.width / d.photoSize.height,
      renderAspect: d.renderSize.width / d.renderSize.height,
    };
    const jpeg = await page.evaluate(async ({ pB64, rB64, meta }) => {
      const load = (src) => new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => rej(new Error("图片加载失败 " + src.slice(0, 40)));
        im.src = src;
      });
      const photo = await load("data:image/jpeg;base64," + pB64);
      const render = await load("data:image/png;base64," + rB64);
      const H = meta.targetH;
      const photoW = Math.max(1, Math.round(H * meta.photoAspect));
      const renderW = Math.max(1, Math.round(H * meta.renderAspect));
      const pad = 26, gutter = 20, headerH = 96, labelH = 0, footerPad = 20;
      const width = photoW + renderW + gutter + pad * 2;
      const verdictColor = { pass: "#2f7d4f", partial: "#b5761c", fail: "#b33a32" }[meta.verdict] || "#666";
      const wrap = (ctx, text, maxW, font) => {
        ctx.font = font;
        const lines = [];
        let line = "";
        for (const ch of String(text)) {
          if (ch === "\n") { lines.push(line); line = ""; continue; }
          if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch === " " ? "" : ch; }
          else line += ch;
        }
        if (line) lines.push(line);
        return lines;
      };
      // 先量文字，算底部高度
      const probe = document.createElement("canvas").getContext("2d");
      const diffFont = '16px "Microsoft YaHei", "Segoe UI", sans-serif';
      const diffMaxW = width - pad * 2 - 14;
      const diffLines = [];
      for (const t of meta.differences) {
        for (const ln of wrap(probe, "· " + t, diffMaxW, diffFont)) diffLines.push(ln);
      }
      const calLines = [];
      if (meta.calibrationNeeded?.needed) {
        const fields = (meta.calibrationNeeded.fields || []).join("/");
        const reason = meta.calibrationNeeded.reason ? `：${meta.calibrationNeeded.reason}` : "";
        for (const ln of wrap(probe, `标定需修正${fields ? "（" + fields + "）" : ""}${reason}`, diffMaxW, diffFont)) calLines.push(ln);
      }
      if (meta.dataIssues?.length) {
        for (const t of meta.dataIssues) {
          for (const ln of wrap(probe, "数据问题：" + t, diffMaxW, diffFont)) calLines.push(ln);
        }
      }
      if (meta.note) {
        for (const ln of wrap(probe, "备注：" + meta.note, diffMaxW, diffFont)) calLines.push(ln);
      }
      const chipH = 26, chipGap = 10, firstBaselineOffset = chipH + chipGap + 16;
      const footerH = footerPad + firstBaselineOffset + Math.max(0, diffLines.length + calLines.length - 1) * 25 + footerPad;
      const height = headerH + H + footerH;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#f4f2ec";
      ctx.fillRect(0, 0, width, height);
      // 顶栏
      ctx.fillStyle = "#232323";
      ctx.fillRect(0, 0, width, headerH);
      ctx.fillStyle = "#ffffff";
      ctx.font = '600 27px "Microsoft YaHei", "Segoe UI", sans-serif';
      ctx.textBaseline = "alphabetic";
      ctx.fillText(`[${meta.idx}] ${meta.subject || "（未标注拍摄对象）"}`, pad, 36);
      ctx.font = '15px "Consolas", "Microsoft YaHei", monospace';
      ctx.fillStyle = "#d8d5cc";
      const cam = meta.cam || {};
      const groups = meta.groups?.length ? `  组：${meta.groups.join(" / ")}` : "";
      ctx.fillText(
        `机位 (${Number(cam.x).toFixed(2)}, ${Number(cam.z).toFixed(2)})  yaw=${Number(cam.yaw).toFixed(1)}°  ` +
        `h=${Number(cam.h).toFixed(2)}m  pitch=${Number(cam.pitch).toFixed(1)}°  fov=${Number(cam.fov).toFixed(0)}°(垂直)` +
        `  画幅 ${meta.photoSize.width}x${meta.photoSize.height}${groups}`,
        pad, 64,
      );
      ctx.font = '13px "Consolas", monospace';
      ctx.fillStyle = "#9d9a91";
      ctx.fillText(`标定来源：${meta.calSource || "default"}`, pad, 85);
      // 图
      const top = headerH;
      ctx.fillStyle = "#fff";
      ctx.fillRect(pad - 2, top - 2, photoW + 4, H + 4);
      ctx.fillRect(pad + photoW + gutter - 2, top - 2, renderW + 4, H + 4);
      ctx.drawImage(photo, pad, top, photoW, H);
      ctx.drawImage(render, pad + photoW + gutter, top, renderW, H);
      // 图角标
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      ctx.fillRect(pad, top + H - 30, 62, 30);
      ctx.fillRect(pad + photoW + gutter + renderW - 62, top + H - 30, 62, 30);
      ctx.fillStyle = "#fff";
      ctx.font = '15px "Microsoft YaHei", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("实拍", pad + 31, top + H - 9);
      ctx.fillText("渲染", pad + photoW + gutter + renderW - 31, top + H - 9);
      ctx.textAlign = "left";
      // 底栏
      const fy = top + H;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, fy, width, footerH);
      ctx.fillStyle = verdictColor;
      ctx.fillRect(pad, fy + footerPad, 86, chipH);
      ctx.fillStyle = "#fff";
      ctx.font = '600 15px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.fillText({ pass: "PASS", partial: "PARTIAL", fail: "FAIL" }[meta.verdict], pad + 43, fy + footerPad + 18);
      ctx.textAlign = "left";
      ctx.fillStyle = "#1f1f1f";
      ctx.font = '16px "Microsoft YaHei", "Segoe UI", sans-serif';
      let ty = fy + footerPad + firstBaselineOffset;
      const lineH = 25;
      for (const ln of diffLines) {
        ctx.fillStyle = "#1f1f1f";
        ctx.fillText(ln, pad, ty);
        ty += lineH;
      }
      for (const ln of calLines) {
        ctx.fillStyle = ln.startsWith("数据问题") ? "#6b3fa0" : "#8a4b1f";
        ctx.fillText(ln, pad, ty);
        ty += lineH;
      }
      // 无差异文字时占位
      if (!diffLines.length && !calLines.length) {
        ctx.fillStyle = "#777";
        ctx.font = '16px "Microsoft YaHei", sans-serif';
        ctx.fillText("（无差异记录）", pad, fy + footerPad + firstBaselineOffset);
      }
      const compareJpeg = canvas.toDataURL("image/jpeg", 0.9);
      // ---------- 环境局部对照（地面/铺装、植物/花池、家具/附着物） ----------
      const envCrops = meta.envCrops || [];
      const envPairH = 250, envPad = 20, envGutter = 12, envLabelH = 30, envGap = 16, envHeaderH = 46;
      const envRows = envCrops.map((c) => {
        const p = c.rect, ps = meta.photoSize;
        const sx = Math.max(0, Math.round(p[0] * ps.width)), sy = Math.max(0, Math.round(p[1] * ps.height));
        const sw = Math.max(1, Math.round(p[2] * ps.width)), sh = Math.max(1, Math.round(p[3] * ps.height));
        const rw = meta.renderSize ? meta.renderSize.width : ps.width, rh = meta.renderSize ? meta.renderSize.height : ps.height;
        const rx = Math.max(0, Math.round(p[0] * rw)), ry = Math.max(0, Math.round(p[1] * rh));
        const rsw = Math.max(1, Math.round(p[2] * rw)), rsh = Math.max(1, Math.round(p[3] * rh));
        const pW = Math.round(envPairH * (sw / sh)), rW = Math.round(envPairH * (rsw / rsh));
        return { label: c.label, sx, sy, sw, sh, rx, ry, rsw, rsh, pW, rW };
      });
      const envWidth = envPad * 2 + Math.max(...envRows.map((r) => r.pW + r.rW + envGutter));
      const envHeight = envHeaderH + envPad * 2 + envRows.reduce((n, r) => n + envLabelH + envPairH + envGap, 0) - envGap;
      const ec = document.createElement("canvas");
      ec.width = envWidth; ec.height = envHeight;
      const ex = ec.getContext("2d");
      ex.fillStyle = "#f4f2ec"; ex.fillRect(0, 0, envWidth, envHeight);
      ex.fillStyle = "#232323"; ex.fillRect(0, 0, envWidth, envHeaderH);
      ex.fillStyle = "#fff"; ex.font = '600 21px "Microsoft YaHei", "Segoe UI", sans-serif';
      ex.fillText(`[${meta.idx}] 环境局部对照 · ${envRows.length} 处（实拍 ←｜渲染 →）`, envPad, 30);
      let ey = envHeaderH + envPad;
      envRows.forEach((r, ri) => {
        ex.fillStyle = "#333"; ex.font = '600 17px "Microsoft YaHei", sans-serif';
        ex.fillText(`${ri + 1}. ${r.label}`, envPad, ey + 20);
        const iy = ey + envLabelH + 18;
        ex.fillStyle = "#999"; ex.font = '13px "Microsoft YaHei", sans-serif';
        ex.fillText("实拍", envPad, iy - 6);
        ex.fillText("渲染", envPad + r.pW + envGutter, iy - 6);
        ex.fillStyle = "#fff"; ex.fillRect(envPad - 2, iy - 2, r.pW + 4, envPairH + 4);
        ex.fillRect(envPad + r.pW + envGutter - 2, iy - 2, r.rW + 4, envPairH + 4);
        ex.drawImage(photo, r.sx, r.sy, r.sw, r.sh, envPad, iy, r.pW, envPairH);
        ex.drawImage(render, r.rx, r.ry, r.rsw, r.rsh, envPad + r.pW + envGutter, iy, r.rW, envPairH);
        ey += envLabelH + envPairH + envGap;
      });
      return { compareJpeg, envJpeg: ec.toDataURL("image/jpeg", 0.9) };
    }, { pB64: photoB64, rB64: renderB64, meta });
    const img = Buffer.from(jpeg.compareJpeg.split(",")[1], "base64");
    fs.writeFileSync(path.join(OUT, d.compare), img);
    const envImg = Buffer.from(jpeg.envJpeg.split(",")[1], "base64");
    fs.writeFileSync(path.join(OUT, d.envCompare), envImg);
    console.log(`[compare] ${d.compare} ${(img.length / 1024).toFixed(0)}KB  ${d.verdict}`);
    console.log(`[env]     ${d.envCompare} ${(envImg.length / 1024).toFixed(0)}KB`);
  }

  // ---------- 拼版 contact.jpg ----------
  if (!only.size && shotsData.length > 1) {
    const contactB64s = shotsData.map((d) => ({
      idx: d.idx, b64: base64Of(path.join(OUT, d.compare)), verdict: d.verdict,
      w: imageSize(path.join(OUT, d.compare)).width, h: imageSize(path.join(OUT, d.compare)).height,
    }));
    const jpeg = await page.evaluate(async (items) => {
      const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
      const imgs = await Promise.all(items.map((it) => load("data:image/jpeg;base64," + it.b64))); 
      const cols = 2, cellW = 760, cellH = 500, gap = 14, pad = 20;
      const rows = Math.ceil(imgs.length / cols);
      const width = pad * 2 + cols * cellW + (cols - 1) * gap;
      const height = pad * 2 + rows * cellH + (rows - 1) * gap;
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#e8e5dd"; ctx.fillRect(0, 0, width, height);
      imgs.forEach((im, i) => {
        const c = i % cols, r = Math.floor(i / cols);
        const x = pad + c * (cellW + gap), y = pad + r * (cellH + gap);
        ctx.fillStyle = "#fff"; ctx.fillRect(x - 2, y - 2, cellW + 4, cellH + 4);
        const s = Math.min(cellW / im.naturalWidth, cellH / im.naturalHeight);
        const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
        ctx.drawImage(im, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);
      });
      return canvas.toDataURL("image/jpeg", 0.88);
    }, contactB64s);
    fs.writeFileSync(path.join(OUT, "contact.jpg"), Buffer.from(jpeg.split(",")[1], "base64"));
    console.log(`[compare] contact.jpg`);
  }
} finally {
  await browser.close().catch(() => {});
}

// ---------- report.json ----------
const summary = { count: shotsData.length, pass: 0, partial: 0, fail: 0 };
for (const d of shotsData) summary[d.verdict]++;
const issuesSummary = { clipping: [], zfight: [], floating: [], missingProps: [] };
for (const d of shotsData) {
  for (const k of Object.keys(issuesSummary)) {
    for (const item of d.issues[k] || []) issuesSummary[k].push({ idx: d.idx, item });
  }
}
const dataIssuesSummary = [];
for (const d of shotsData) for (const item of d.dataIssues) dataIssuesSummary.push({ idx: d.idx, item });
const report = {
  schema: "sfhp-qa-report/1",
  generatedAt: new Date().toISOString(),
  region: REGION,
  scene: SCENE,
  out: path.relative(WORKSPACE, OUT).replace(/\\/g, "/"),
  sourceManifest: path.relative(WORKSPACE, manifestPath).replace(/\\/g, "/"),
  findings: findingsPath && fs.existsSync(findingsPath) ? path.relative(WORKSPACE, findingsPath).replace(/\\/g, "/") : null,
  summary,
  shots: shotsData.map((d) => ({
    idx: d.idx,
    photo: d.photo,
    render: d.render,
    compare: d.compare,
    verdict: d.verdict,
    differences: d.differences,
    differencesByCategory: d.differencesByCategory,
    calibrationNeeded: d.calibrationNeeded,
    issues: d.issues,
    zfightCheck: d.zfightCheck,
    geometryCheck: d.geometryCheck,
    subject: d.subject,
    groups: d.groups,
    problemKinds: d.problemKinds,
    cam: d.cam,
    calSource: d.calSource,
    photoSize: d.photoSize,
    renderSize: d.renderSize,
    envCompare: d.envCompare,
    dataIssues: d.dataIssues,
    note: d.note,
  })),
  issuesSummary,
  dataIssuesSummary,
  problemKindsSummary: shotsData.reduce((m, d) => {
    for (const k of d.problemKinds) m[k] = (m[k] || 0) + 1;
    return m;
  }, {}),
  geometryChecks: geometryChecks
    ? {
        applicable: geometryChecks.applicable,
        applicability: geometryChecks.applicability,
        meshCount: geometryChecks.meshCount,
        mergedMeshes: geometryChecks.mergedMeshes,
        cameraCollisions: geometryChecks.cameraCollisions.map((c) => ({ idx: c.idx, at: c.at, hits: c.hits.map((h) => h.material) })),
        sunkCount: geometryChecks.sunk.length,
        floatingCount: geometryChecks.floating.length,
        overlapCount: geometryChecks.overlaps.length,
        sunk: geometryChecks.sunk.slice(0, 10),
        floating: geometryChecks.floating.slice(0, 10),
        overlaps: geometryChecks.overlaps.slice(0, 10),
      }
    : null,
  rebuildChecklist: findings.rebuildChecklist || [],
  calibration: findings.calibration || null,
  notes: findings.notes || [],
};
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
console.log(`[done] report.json  pass=${summary.pass} partial=${summary.partial} fail=${summary.fail}`);

// ---------- index.html ----------
const colorClass = { pass: "#2f7d4f", partial: "#b5761c", fail: "#b33a32" };
const rows = shotsData.map((d) => `
      <tr>
        <td class="idx">${d.idx}</td>
        <td>${d.subject || "<span class=muted>未标注</span>"}<div class="meta">${d.groups.join(" / ")}</div></td>
        <td><span class="v" style="background:${colorClass[d.verdict]}">${d.verdict}</span></td>
        <td><a href="${d.compare}">${d.compare}</a></td>
        <td class="diff">${d.differences.map((x) => `<div>· ${escapeHtml(x)}</div>`).join("")}${d.dataIssues.map((x) => `<div class="data">数据问题：${escapeHtml(x)}</div>`).join("")}${d.calibrationNeeded?.needed ? `<div class="cal">标定需修正：${escapeHtml((d.calibrationNeeded.fields || []).join("/"))} ${escapeHtml(d.calibrationNeeded.reason || "")}</div>` : ""}</td>
      </tr>`).join("");
function escapeHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${REGION} · ${SCENE} 对照报告</title>
<style>
body{margin:24px;background:#efede6;color:#222;font:15px/1.5 "Microsoft YaHei","Segoe UI",sans-serif}
h1{font-size:22px;margin:0 0 4px}
.sub{color:#777;margin-bottom:18px}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(430px,1fr));gap:14px;margin-bottom:26px}
.card{background:#fff;padding:8px}
.card img{width:100%;display:block}
table{background:#fff;border-collapse:collapse;width:100%}
th,td{padding:8px 10px;border-bottom:1px solid #e4e1d8;vertical-align:top;text-align:left}
th{background:#e6e2d7;font-size:13px}
.idx{width:40px;color:#888}
.v{color:#fff;padding:1px 7px;border-radius:2px;font-size:12px}
.meta,.muted{color:#8a877f;font-size:12px}
.diff div{margin:1px 0}
.data{color:#6b3fa0}
.cal{color:#8a4b1f}
</style></head><body>
<h1>${REGION} · ${SCENE} 机位对照</h1>
<div class="sub">渲染目录：${path.relative(WORKSPACE, OUT).replace(/\\/g, "/")} · 共 ${shotsData.length} 张 · PASS ${summary.pass} / PARTIAL ${summary.partial} / FAIL ${summary.fail} · 生成 ${report.generatedAt}</div>
<div class="gallery">${shotsData.map((d) => `<a class="card" href="${d.compare}"><img src="${d.compare}" alt="[${d.idx}] ${d.subject}"></a>`).join("")}</div>
<table><thead><tr><th>#</th><th>拍摄对象</th><th>判定</th><th>对照图</th><th>差异 / 问题</th></tr></thead><tbody>${rows}</tbody></table>
</body></html>`;
fs.writeFileSync(path.join(OUT, "index.html"), html);
console.log(`[done] index.html`);
