// tools/scene/lib/diagnose.mjs
// 构建自检：统计完全共面/重复的三角形（同材质 + 同法线 + 同平面 + 同质心），用于发现 z-fighting 隐患。
const round = (v, n = 3) => Math.round(v * 10 ** n) / 10 ** n;

export function findCoincidentFaces(root, nodeName) {
  const top = root.listNodes().filter((n) => n.getName() === nodeName);
  const prims = [];
  const walk = (n) => {
    const mesh = n.getMesh();
    if (mesh) for (const p of mesh.listPrimitives()) prims.push(p);
    for (const c of n.listChildren()) walk(c);
  };
  for (const n of top) walk(n);

  let triangles = 0;
  const buckets = new Map();
  const exact = new Set();
  let repeatedFaces = 0;
  for (const prim of prims) {
    const posAcc = prim.getAttribute("POSITION");
    const idxAcc = prim.getIndices();
    if (!posAcc || !idxAcc) continue;
    const pos = posAcc.getArray();
    const idx = idxAcc.getArray();
    const mat = prim.getMaterial()?.getName() ?? "(none)";
    for (let t = 0; t < idx.length; t += 3) {
      const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
      const a = [pos[i0 * 3], pos[i0 * 3 + 1], pos[i0 * 3 + 2]];
      const b = [pos[i1 * 3], pos[i1 * 3 + 1], pos[i1 * 3 + 2]];
      const c = [pos[i2 * 3], pos[i2 * 3 + 1], pos[i2 * 3 + 2]];
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      const un = [n[0] / len, n[1] / len, n[2] / len];
      const d = un[0] * a[0] + un[1] * a[1] + un[2] * a[2];
      const centroid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
      const key = `${mat}|${round(un[0])},${round(un[1])},${round(un[2])}|${round(d, 2)}|${round(centroid[0], 2)},${round(centroid[1], 2)},${round(centroid[2], 2)}`;
      // 厘米级质心桶会把同一小叶片上的不同三角形计在一起。另以实际三个顶点
      // 比较重复面，循环换序、反向、不同材质也要能查到。
      const vertices = [a,b,c].map(v => v.join(",")).sort().join("|");
      if (exact.has(vertices)) repeatedFaces++;
      exact.add(vertices);
      triangles++;
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
  }
  const byMaterial = {};
  let dupTotal = 0;
  for (const k of buckets.keys()) {
    const [mat, , , cm] = k.split("|");
    const dup = buckets.get(k) - 1;
    if (dup > 0) {
      byMaterial[mat] = (byMaterial[mat] ?? 0) + dup;
      dupTotal += dup;
    }
  }
  return {
    node: nodeName,
    triangles,
    planeCentroidBuckets: buckets.size,
    coincidentTriangles: dupTotal,
    repeatedFaces,
    byMaterial,
  };
}
