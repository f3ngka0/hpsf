#!/usr/bin/env node
/**
 * 诊断：列出指定 region 内各 mesh 的世界 bbox / 名称 / 材质，
 * 用于区分合并材质 bbox（如 gate2-white）与真正的单体墙/楼。
 *
 * 用法：
 *   node tools/scene/qa/inspect-meshes.mjs --model tools/scene/out/campus.v2c.gz.js
 *   node tools/scene/qa/inspect-meshes.mjs --model ... --filter gate2 --region 130,190,-100,-55
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(HERE, "../../..");
const args = Object.fromEntries(process.argv.slice(2).reduce((a, cur, i, arr) => {
  if (cur.startsWith("--") && i + 1 < arr.length && !arr[i + 1].startsWith("--")) a.push([cur.slice(2), arr[i + 1]]);
  return a;
}, []));
const model = path.resolve(WORKSPACE, args.model || "tools/scene/out/campus.v2c.gz.js");
if (!fs.existsSync(model)) throw new Error(`model 不存在: ${model}`);
const filter = (args.filter || "gate2").toLowerCase();
const region = (args.region || "130,190,-100,-55").split(",").map(Number);
if (region.length !== 4 || region.some((n) => !Number.isFinite(n))) throw new Error("--region 需 minX,maxX,minZ,maxZ");

const browser = await chromium.launch({
  channel: "msedge", headless: true,
  args: ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--disable-web-security"],
});
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
const wrapper = fs.readFileSync(model);
await page.route("**/models/campus.glb.gz.js*", (route) => route.fulfill({ status: 200, contentType: "application/javascript; charset=utf-8", body: wrapper }));
await page.route("**/models/campus.glb.js*", (route) => route.fulfill({ status: 404, body: "" }));

let siteUrl = "http://127.0.0.1:8123/index.html";
try {
  const r = await fetch(siteUrl);
  if (!r.ok) throw new Error(String(r.status));
} catch {
  console.log("[site] 8123 不通，请先起 python -m http.server 8123");
  process.exit(2);
}
await page.goto(siteUrl, { waitUntil: "domcontentloaded", timeout: 150000 });
await page.waitForFunction(() => window.__CAMPUS__?.ready === true, null, { timeout: 180000 });
await page.evaluate(() => window.__HEPU_SCENE__.world.setTime?.("day"));

const rows = await page.evaluate(({ filter, region }) => {
  const w = window.__HEPU_SCENE__.world;
  const meshes = [];
  w.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const matName = mats.map((m) => m?.name || "").join(",");
    if (filter && !matName.toLowerCase().includes(filter) && !String(o.name).toLowerCase().includes(filter)) return;
    const V = o.position.constructor;
    let bb = o.geometry?.boundingBox;
    if (!bb && o.geometry?.attributes?.position) {
      o.geometry.computeBoundingBox();
      bb = o.geometry.boundingBox;
    }
    if (!bb) return;
    const corners = [];
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      corners.push(new V(x, y, z).applyMatrix4(o.matrixWorld));
    }
    const min = { x: Infinity, y: Infinity, z: Infinity }, max = { x: -Infinity, y: -Infinity, z: -Infinity };
    for (const c of corners) { min.x = Math.min(min.x, c.x); min.y = Math.min(min.y, c.y); min.z = Math.min(min.z, c.z); max.x = Math.max(max.x, c.x); max.y = Math.max(max.y, c.y); max.z = Math.max(max.z, c.z); }
    if (max.x < region[0] || min.x > region[1] || max.z < region[2] || min.z > region[3]) return;
    let chain = [];
    let p = o.parent;
    for (let i = 0; i < 4 && p; i++, p = p.parent) chain.push(p.name || "(noname)");
    const tri = o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position?.count || 0) / 3;
    meshes.push({
      name: o.name || "(noname)", material: matName, tri: Math.round(tri), visible: o.visible,
      parent: chain.join(" < "), min, max,
      span: [max.x - min.x, max.y - min.y, max.z - min.z].map((n) => +n.toFixed(2)),
    });
  });
  return meshes;
}, { filter, region });

rows.sort((a, b) => (a.min.x - b.min.x) || (a.min.z - b.min.z) || (a.min.y - b.min.y));
for (const r of rows) {
  console.log(`${r.name.padEnd(34)} ${r.material.padEnd(20)} tri=${String(r.tri).padStart(4)} x=[${r.min.x.toFixed(2)}..${r.max.x.toFixed(2)}] y=[${r.min.y.toFixed(2)}..${r.max.y.toFixed(2)}] z=[${r.min.z.toFixed(2)}..${r.max.z.toFixed(2)}] span=${r.span.join("/")} parent=${r.parent}`);
}
console.log(`\n# ${rows.length} meshes matching "${filter}" in region ${region.join(",")}`);

await browser.close();
