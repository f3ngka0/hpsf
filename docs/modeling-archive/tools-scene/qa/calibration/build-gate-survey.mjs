#!/usr/bin/env node
/**
 * 合并 recon/gate/cameras.json（surveyor 权威相机）与 tools/scene/qa/calibration/gate.json
 * （本地 subject/short/groups），生成 task-5 用的 gate.survey.json。
 * 相机数值一律取 cameras.json；本地只补文字/分组，避免同一 idx 两套标定混用。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(HERE, "../../../..");
const camerasPath = path.join(WORKSPACE, "recon/gate/cameras.json");
const localPath = path.join(HERE, "gate.json");
const cameras = JSON.parse(fs.readFileSync(camerasPath, "utf8"));
const local = JSON.parse(fs.readFileSync(localPath, "utf8"));

const shots = (cameras.cameras || []).map((c) => {
  const l = local.shots?.[String(c.idx)] || {};
  return {
    idx: c.idx,
    x: c.x, z: c.z, yaw: c.yaw, h: c.h, pitch: c.pitch, fov: c.fov,
    aspect: c.aspect,
    w: c.w, hPx: c.hPx,
    subject: l.subject || "",
    groups: l.groups || [c.classification || ""],
    short: l.short || `shot${c.idx}`,
    note: [
      `survey yaw=${c.yaw}°（标注 ${c.yawAnnotated}°）`,
      `confidence=${c.confidence || "-"}`,
      `qaWeight=${c.qaWeight ?? "-"}`,
      l.note || "",
    ].filter(Boolean).join("；"),
    qaWeight: c.qaWeight,
    confidence: c.confidence,
    classification: c.classification,
    source: "recon/gate/cameras.json",
  };
});

const out = {
  region: "校门",
  generatedBy: "tools/scene/qa/calibration/build-gate-survey.mjs",
  basis: "相机数值取 recon/gate/cameras.json（surveyor v1，门位以 spec 的 (154.75,-75~-77.5) 为基准）；subject/short/groups 取本地 gate.json。",
  defaults: { h: 1.65, pitch: 0, fov: 55, longEdge: 1600 },
  shots,
};
const target = path.join(HERE, "gate.survey.json");
fs.writeFileSync(target, JSON.stringify(out, null, 2));
console.log(`[ok] ${path.relative(WORKSPACE, target)}  ${shots.length} 张`);
