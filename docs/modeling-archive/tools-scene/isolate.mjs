import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "out");
const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });

async function run(tag, routeData, routeModel, shot) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 1 });
  if (routeData) {
    await page.route("**/data/campus.js*", (r) => r.fulfill({ status: 200, contentType: "application/javascript; charset=utf-8", body: fs.readFileSync(path.join(OUT, "campus.gate.js"), "utf8") }));
  }
  if (routeModel) {
    await page.route("**/models/campus.glb.gz.js*", (r) => r.fulfill({ status: 200, contentType: "application/javascript; charset=utf-8", body: fs.readFileSync(path.join(OUT, "campus.glb.gz.js"), "utf8") }));
  }
  await page.goto("http://127.0.0.1:8123/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__CAMPUS__ && window.__CAMPUS__.ready === true, null, { timeout: 180000 });
  if (process.env.WAIT_MS) await page.waitForTimeout(Number(process.env.WAIT_MS));
  await page.evaluate(() => document.querySelectorAll("#loader, .pop-panel, .radar, .key-hint, .labels, #ui").forEach((el) => (el.style.display = "none")));
  const dataUrl = await page.evaluate((s) => {
    const w = window.__HEPU_SCENE__.world;
    const cam = w.camera;
    cam.fov = s.fov; cam.aspect = s.w / s.h; cam.updateProjectionMatrix();
    cam.position.set(s.x, s.h, s.z);
    cam.rotation.order = "YXZ";
    cam.rotation.set(0, -(s.yaw * Math.PI) / 180, 0);
    cam.updateMatrixWorld(true);
    w.renderer.setSize(s.w, s.h, false);
    w.renderer.render(w.scene, cam);
    return { url: w.renderer.domElement.toDataURL("image/png"), pos: cam.position.toArray(), rot: [cam.rotation.x, cam.rotation.y, cam.rotation.z], info: { calls: w.renderer.info.render.calls, tris: w.renderer.info.render.triangles }, cap: w.capture ? w.capture().slice(0, 30) : "no-capture" };
  }, shot);
  const out = typeof dataUrl === "string" ? { url: dataUrl } : dataUrl;
  console.log(tag, "pos", out.pos, "rot", out.rot, "info", out.info, "cap", out.cap);
  const buf = Buffer.from(out.url.split(",")[1], "base64");
  fs.writeFileSync(path.join(OUT, `isolate_${tag}.png`), buf);
  console.log(tag, buf.length, await page.evaluate(() => (window.__HEPU_SCENE__ ? 'scene' : 'none')));
  await page.close();
}

const shotA = { x: 98.03, z: -67.61, yaw: 145.9, h: 1.65, fov: 55, w: 1600, h: 1200 };
const shotB = { x: 100, z: -77.5, yaw: 90, h: 1.65, fov: 55, w: 1600, h: 1000 };
await run("baseA", false, false, shotA);
await run("dataA", true, false, shotA);
await run("modelA", false, true, shotA);
await run("bothB", true, true, shotB);
await browser.close();
