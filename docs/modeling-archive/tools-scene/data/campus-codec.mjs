import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";

// basE91 alphabet used by the engine's __decB91 (assets/campus-engine.js).
const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,./:;<=>?@[]^_`{|}~'";
const INDEX = new Int16Array(128).fill(-1);
for (let i = 0; i < ALPHABET.length; i++) INDEX[ALPHABET.charCodeAt(i)] = i;

/** Decode basE91 string -> Uint8Array (same algorithm/order as engine's __decB91). */
export function b91decode(str) {
  const out = new Uint8Array(Math.ceil(str.length * 0.82) + 4);
  let p = 0, v = -1, b = 0, n = 0;
  for (let i = 0; i < str.length; i++) {
    const c = INDEX[str.charCodeAt(i)];
    if (c < 0) continue;
    if (v < 0) v = c;
    else {
      v += c * 91;
      b |= v << n;
      n += (v & 8191) > 88 ? 13 : 14;
      do { out[p++] = b & 255; b >>>= 8; n -= 8; } while (n > 7);
      v = -1;
    }
  }
  if (v >= 0) out[p++] = (b | (v << n)) & 255;
  return out.subarray(0, p);
}

/** Encode Uint8Array -> basE91 string (inverse of b91decode / engine's __decB91). */
export function b91encode(bytes) {
  let b = 0, n = 0, s = "";
  for (let i = 0; i < bytes.length; i++) {
    b |= bytes[i] << n;
    n += 8;
    if (n > 13) {
      let v = b & 8191;
      if (v > 88) { b >>>= 13; n -= 13; }
      else { v = b & 16383; b >>>= 14; n -= 14; }
      s += ALPHABET[v % 91] + ALPHABET[Math.floor(v / 91)];
    }
  }
  if (n) {
    s += ALPHABET[(b & 8191) % 91];
    const hi = Math.floor((b & 8191) / 91);
    if (n > 7 || hi > 0) s += ALPHABET[hi];
  }
  return s;
}

const B_RE = /var B\s*=\s*"([^"]*)"/;
const COMMENT_RE = /\/\* Optimized campus data[^\n]*\n/;

export function extractPayloadText(fileText) {
  const m = B_RE.exec(fileText);
  if (!m) throw new Error("base91 payload `var B=\"...\"` not found");
  return m[1];
}

/** decode(campus.js text|file path) -> { data, payloadBytes, gzBytes, jsonBytes } */
export function decode(source) {
  const text = fs.existsSync(source) && fs.statSync(source).isFile() && !source.includes('window.__HEPU')
    ? fs.readFileSync(source, "utf8")
    : source;
  const payload = extractPayloadText(text);
  const gz = b91decode(payload);
  const json = zlib.gunzipSync(Buffer.from(gz)).toString("utf8");
  return { data: JSON.parse(json), payload, gz, json };
}

const fmtKB = (n) => (n / 1024).toFixed(1);

/** Replaces only the payload + header comment, preserving the whole IIFE wrapper. */
export function encode(data, { template, payload: givenPayload } = {}) {
  const base = template ?? fs.readFileSync(DEFAULT_DATA_FILE, "utf8");
  const jsonText = JSON.stringify(data);
  const gz = zlib.gzipSync(Buffer.from(jsonText, "utf8"), { level: 9 });
  const payload = givenPayload ?? b91encode(new Uint8Array(gz));
  const header = `/* Optimized campus data (${fmtKB(gz.length)} KB gz from ${fmtKB(Buffer.byteLength(jsonText))} KB). */`;
  let text = base.replace(B_RE, () => `var B="${payload}"`);
  if (COMMENT_RE.test(text)) text = text.replace(COMMENT_RE, header + "\n");
  else text = header + "\n" + text;
  return { text, jsonText, gz, payload };
}

export const DEFAULT_DATA_FILE = new URL("../../../data/campus.js", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

/** Decode -> re-encode with the original wrapper -> decode again -> deep compare. */
export function roundtrip(file = DEFAULT_DATA_FILE) {
  const src = fs.readFileSync(file, "utf8");
  const original = decode(src);
  const encoded = encode(original.data, { template: src });
  const again = decode(encoded.text);
  const stable = stableStringify(original.data);
  const hash = (o) => crypto.createHash("sha256").update(stableStringify(o)).digest("hex");
  const result = {
    source: file,
    originalBytes: src.length,
    payloadChars: original.payload.length,
    gzBytes: original.gz.length,
    jsonBytes: Buffer.byteLength(original.json),
    reencodedChars: encoded.text.length,
    reencodedPayloadChars: encoded.payload.length,
    reencodedGzBytes: encoded.gz.length,
    reencodedJsonBytes: Buffer.byteLength(encoded.jsonText),
    jsonEqual: original.json === encoded.jsonText,
    deepEqual: isDeepStrictEqual(original.data, again.data),
    sha256Original: hash(original.data),
    sha256Decoded: hash(again.data),
    topLevelKeys: Object.keys(original.data),
    counts: countSummary(original.data),
  };
  return result;
}

export function countSummary(data) {
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (Array.isArray(v)) out[k] = v.length;
    else if (v && typeof v === "object") out[k] = Object.keys(v).length;
    else out[k] = v;
  }
  return out;
}

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  return "{" + Object.keys(value).sort().map((k) => JSON.stringify(k) + ":" + stableStringify(value[k])).join(",") + "}";
}

if (process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  const res = roundtrip(process.argv[2]);
  const here = path.dirname(fileURLToPath(import.meta.url));
  const outDir = path.resolve(here, "../out");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "campus.roundtrip.json");
  fs.writeFileSync(outFile, JSON.stringify(res, null, 2) + "\n");
  console.log(JSON.stringify(res, null, 2));
  console.log(`\n[roundtrip] wrote ${outFile}`);
  console.log(`[roundtrip] deepEqual=${res.deepEqual} jsonEqual=${res.jsonEqual} sha=${res.sha256Original}`);
  if (!res.deepEqual) process.exitCode = 1;
}
