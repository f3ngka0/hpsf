import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BASE = "D:/code/sfhp";
const codec = await import(pathToFileURL(path.join(BASE, "tools/scene/data/campus-codec.mjs")).href);
console.log(Object.keys(codec));

const decoded = await codec.decode(path.join(BASE, "data/campus.js"));
const data = decoded.__HEPU_CAMPUS_DATA__ || decoded.data || decoded;
