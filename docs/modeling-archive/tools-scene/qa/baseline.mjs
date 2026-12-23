import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const OUT = "D:/code/sfhp/tools/qa/baseline";
fs.mkdirSync(OUT, { recursive: true });

const shots = [
  // 校门区 baseline sample
  { id: "gate-p3", x: 98.0, z: -67.6, yaw: 145.9, h: 1.65, fov: 55, w: 1600, hgt: 1200 },
  { id: "gate-p6", x: 108.04, z: -69.44, yaw: 295.9, h: 1.65, fov: 55, w: 1600, hgt: 1200 },
  { id: "gate-p10", x: 100.23, z: -147.23, yaw: 0.7, h: 1.65, fov: 55, w: 1600, hgt: 1200 },
];

const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 1 });
page.on("console", (m) => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 200)); });
await page.goto("http://127.0.0.1:8123/index.html", { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__CAMPUS__ && window.__CAMPUS__.ready === true, null, { timeout: 180000 });
console.log("ready");
await page.evaluate(() => {
  document.querySelectorAll("#loader, .pop-panel, .radar, .key-hint, .labels, #ui").forEach((el) => (el.style.display = "none"));
});
for (const s of shots) {
  const data = await page.evaluate(async (s) => {
    const world = window.__HEPU_SCENE__.world;
    const cam = world.camera;
    const yaw = (s.yaw * Math.PI) / 180;
    const pitch = 0;
    cam.fov = s.fov;
    cam.aspect = s.w / s.hgt;
    cam.updateProjectionMatrix();
    cam.position.set(s.x, s.h, s.z);
    cam.rotation.order = "YXZ";
    cam.rotation.set(pitch, -yaw, 0);
    cam.updateMatrixWorld(true);
    const r = world.renderer, sc = world.scene;
    r.setSize(s.w, s.hgt, false);
    r.render(sc, cam);
    return r.domElement.toDataURL("image/png");
  }, s);
  const buf = Buffer.from(data.split(",")[1], "base64");
  fs.writeFileSync(path.join(OUT, `${s.id}.png`), buf);
  console.log("shot", s.id, buf.length);
}
await browser.close();
