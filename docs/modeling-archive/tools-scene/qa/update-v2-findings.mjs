import fs from 'node:fs';

const src = JSON.parse(fs.readFileSync(new URL('./findings/校门.v2precheck.json', import.meta.url)));
src.scene = 'v2c';
src.basis = '终验（v2c，预检修正版）。model=tools/scene/out/campus.v2c.gz.js（12:43，512 nodes/2.71M tris，已裁北墙到 -82、补拱腹 soffit）；cameras=recon/gate/cameras.json gate-v3；calibration=gate.survey.qa.json（v3，无手改）；v2d 尚未应用 HemisphereLight groundColor #d9d5c9。';
src.notes = [
  '本轮对象是 v2c；不是最终验收，v2d 光照改动后需复测 p1。',
  'lead 更正：门楼两侧/右侧白墙不是新增翼墙。gate2-white 的合并 bbox 含北塔/门楼/门卫室/岗亭；[9] 大白墙 = 门卫值班室南立面；[8] 右墙 = legacy north-boundary-wall 保留段（z≤-82），scene 将裁到 z≤-105。旧“新翼墙”“相机穿模”结论作废。',
  'fov80 可用：p1 门楼竖向占 720px 画面的约 76%，实拍顶部裁切、基底/门楼约 >74%；不要再要求 fov≈60~70 或前移相机。',
  'v2c 改进：顶部橄榄绿横带消失、拱腹斑马纹消失、大理石变白；但拱腹整体偏深棕、檐口 soffit 偏白；铜牌/圆窗仍偏小偏暗。',
  '门卫值班室体块已存在，但 [9] 5 块牌是纯黄方块、墨绿窗只剩白框；行人门/道闸/蓝亭/蓝色大牌仍缺，所以 [9] 判 partial 而不是 fail。',
  '[8] zfight 7.23% 仍是最高，热点在红砖带/花池边缘，主要是高频贴图 moiré/aliasing 而非全部 z-fighting；v2c 共面诊断待跑。',
  '已知未改：相邻区（旧灰楼/红瓦楼/题字墙/运动场/办公楼/道闸）未重建，[7] 被 training 楼遮挡；门区红砖带/绿篱/低模球树压进 [4][5][6][7][8] 前景。'
];
src.p0 = [
  'P0-1 [9] 门卫值班室材质/铜牌：5 块纯黄方块无铜色/字/边框，墨绿玻璃窗只剩白框，门/闸机/蓝亭/行人门/大牌仍缺；体块正确，不要拆geom。',
  'P0-2 [8] 右侧 legacy north-boundary-wall 保留段（z≤-82）仍入画并形成白墙；按 lead 已让 scene 裁到 z≤-105，等 v2d 复测。相机 bbox 重合不算穿模。',
  'P0-3 [1] 拱腹/檐口材质：绿带与斑马纹已修，但拱腹实心深棕、内拱偏暗，照片是浅灰/米白内拱+细线；大理石格线仍过粗过规整。',
  'P0-4 环境/相邻区：红砖带/绿篱/低模球树压入路面和运动场，旧实训大楼/旧住宅仍在；红瓦楼/题字墙/办公楼/道闸未建。',
  'P0-5 z-fight：v2c [8]7.23%、[6]4.53%、[2]3.91%，仍高于 <1% 目标；gate2-joint 共面 34（v1 20）待定位，红砖带热点以贴图 moiré 为主。'
];

const S = src.shots;

S['0'].differencesByCategory['建筑主体'] = [
  '门楼居中/尺度与截图基本一致；两侧白墙/绿压顶是 legacy 边界墙保留段，不是新增翼墙；截图两侧是临街商住楼，仍不应有通长白墙。'
];
S['0'].issues.clipping = ['门楼两侧 legacy 边界墙/绿压顶保留段，实拍是临街商铺；非新增翼墙，属旧环境残留。'];
S['0'].dataIssues = ['百度街景手机截图，非原始照片', 'qaWeight0.4'];
S['0'].note = '位置对；最大差异是 legacy 边界墙残留、城市街道/车辆占位；无新翼墙。';

S['1'].subject = '校门东立面（百度街景用户图；v3 fov80）';
S['1'].differencesByCategory['建筑主体'] = [
  'v2c 门楼完整入画，两墩/拱/塔宽度分界接近实拍；fov80 竖向占比约 76%，与实拍裁切 (>74%) 相符，构图不再算标定问题。',
  '顶部橄榄绿横带已消失，拱腹斑马纹已消失；但拱腹整体实心深棕/偏暗，照片内拱偏浅灰；檐口 soffit 偏白。',
  '两侧没有新增翼墙；右缘仍有 legacy 白墙+绿压顶残段。大理石已变白但格线仍过粗过规整，铜牌/圆窗偏小偏暗。'
];
S['1'].differencesByCategory['街道家具'] = [
  '伸缩门/蓝色A字牌在（新增），但行人/面包车/蓝展板/岗亭/灯笼仍缺；A字牌位置偏左。'
];
S['1'].differencesByCategory['相机标定'] = [
  'v3 机位/yaw264.2/fov80 构图可用；残余差异主要来自主体材质/环境/道具，不是 fov 或机位。'
];
S['1'].calibrationNeeded = { needed: false, fields: [], reason: 'fov80 经并排复核可用（约76% vs 实拍>74%）；机位/yaw不变', applied: 'v3 原值' };
S['1'].issues.clipping = ['右缘 legacy 边界墙/绿压顶残段入画；无新翼墙、无相机穿模。'];
S['1'].issues.zfight = [];
S['1'].note = 'fov80 保留；绿带/斑马纹已修，拱腹颜色和残段是下一轮重点。';

S['2'].differencesByCategory['建筑主体'] = ['同 [1] 文件；v3 idx2 yaw255.4/fov55 仅存档，qa0 不单独评分。'];
S['2'].differencesByCategory['相机标定'] = ['[1]/[2] sha256 相同，只保留 [1] 的 264.2/fov80 计分；idx2 不重复计分。'];
S['2'].calibrationNeeded = { needed: true, fields: ['fov'], reason: '重复图 qa0；保留 [1] 的 fov80，idx2 仅存档', applied: 'v3 idx2 原值' };
S['2'].note = '重复图，不重复计分。';

S['8'].subject = '办公楼/道闸前广场（机位右侧被 legacy 北墙占）';
S['8'].differencesByCategory['建筑主体'] = [
  '右侧大白墙+棕压顶是 legacy north-boundary-wall 保留段（z≤-82），不是门区翼墙；lead 已让 scene 裁到 z≤-105，v2c 仍可见该段。',
  '左侧旧 8 层“实训大楼”仍占前景，实拍是开敞办公楼前广场+8层办公楼；旧楼立面/蓝雨棚/楼名均不符。'
];
S['8'].differencesByCategory['地面与铺装'] = [
  '前景红砖带+圆花池/低模绿篱，红砖贴图近景跳动（zfight 7.23%）；实拍沥青+黄线+台阶花池，缺斑马线/道闸区。'
];
S['8'].differencesByCategory['相机标定'] = [
  'v3 (143.2,-78.6)/yaw337 机位真实；gate2-white 合并 bbox 只表示包围盒重叠，不是相机穿模。当前右侧遮挡来自 legacy 北墙，等 v2d 裁墙后复测；不要为避墙改机位。'
];
S['8'].issues.clipping = [
  'legacy north-boundary-wall 保留段 z≤-82 仍在画面右侧（v2c 尚未裁到 -105）；不是门卫室/翼墙，也不构成相机穿模。'
];
S['8'].issues.zfight = ['diff 7.23%，热点在红砖带/圆花池边缘，以贴图高频 moiré/aliasing 为主；等最终版用更稳的纹理过滤/合并验证。'];
S['8'].calibrationNeeded = { needed: false, fields: [], reason: '机位/yaw 不变；右侧是 legacy 北墙遮挡，等 v2d 裁到 z≤-105 后复测', applied: 'v3 原值' };
S['8'].dataIssues = ['依赖相邻区域：办公楼/道闸/蓝棚/岗亭未重建', 'legacy north-boundary-wall 待裁'];
S['8'].note = '右侧是 legacy 北墙，不是门体翼墙/相机穿模；v2d 裁墙后复测。';

S['9'].subject = '门卫值班室南立面（大理石墙/5铜牌/窗）与行人闸机';
S['9'].differencesByCategory['建筑主体'] = [
  '右侧大白墙=门卫值班室南立面（x159.5..168.5/z-88..-83.5），不是新增翼墙，也不是穿模；体块位置正确。',
  '5 块牌全是纯黄方块，缺铜色/字/边框；墨绿框窗只剩白色空框、玻璃几乎不可见；左侧门楼北塔（圆窗/竖铜牌）正常。',
  '背景旧 7 层住宅/旧树列仍错，实拍是 8 层办公楼与樟树。'
];
S['9'].differencesByCategory['街道家具'] = [
  '行人门/蓝牌/红白杆/蓝亭/蓝色大牌/自行车全缺；门卫室前场地被贴图墙压近。'
];
S['9'].differencesByCategory['相机标定'] = [
  'v3 (158.23,-72.11)/yaw0 构图/距离接近实拍；门卫室体块在位，非标定问题。'
];
S['9'].issues.clipping = [];
S['9'].issues.zfight = [];
S['9'].missingProps = [
  '门卫室铜色牌/字/边框、墨绿玻璃、门/窗套/摄像头',
  '行人门/蓝牌/红白杆/蓝亭/蓝色大牌/自行车',
  '8层办公楼、樟树/花池'
];
S['9'].calibrationNeeded = { needed: false, fields: [], reason: '构图与实拍接近；问题是材质/道具/背景，不调机位', applied: 'v3 原值' };
S['9'].dataIssues = ['门卫室体块正确但材质/铜牌/玻璃/门/闸机未做', '背景旧住宅/旧树未替换'];
S['9'].verdict = 'partial';
S['9'].problemKinds = ['材质问题', '植物道具缺失', '依赖相邻区域未重建'];
S['9'].note = '主体在位；5 块纯黄牌+空窗+道具缺失，partial；不是新墙/穿模。';

for (const i of ['0', '3', '4', '5', '6', '7', '10']) {
  const walk = (o) => {
    for (const k of Object.keys(o)) {
      if (typeof o[k] === 'string') o[k] = o[k]
        .replaceAll('新翼墙/白墙', 'legacy 白墙/边界墙')
        .replaceAll('新翼墙', 'legacy 边界墙')
        .replaceAll('新白墙', 'legacy 边界墙')
        .replaceAll('新墙', 'legacy 边界墙')
        .replaceAll('翼墙', 'legacy 边界墙')
        .replaceAll('误建', 'legacy 保留段')
        .replaceAll('新问题', 'legacy 残留问题');
      else if (o[k] && typeof o[k] === 'object') walk(o[k]);
    }
  };
  walk(S[i]);
}

fs.writeFileSync(new URL('./findings/校门.v2.json', import.meta.url), JSON.stringify(src, null, 2));
console.log('wrote findings/校门.v2.json; verdicts=', Object.entries(S).map(([i, s]) => `${i}:${s.verdict}`).join(' '));
