<div align="center">
  <img src="favicon.svg" width="64" height="64" alt="合师漫游图标" />
  <h1>合师漫游</h1>
  <p>基于 Three.js 的合浦师范学校三维校园静态展示站，支持在线浏览与本地离线打开。</p>
  <p>
    <a href="https://f3ngka0.github.io/hpsf-campus/"><img src="https://img.shields.io/badge/Demo-GitHub_Pages-2e614c?style=flat-square" alt="GitHub Pages 在线访问" /></a>
    <img src="https://img.shields.io/badge/Engine-Three.js_WebGL-3b6e5c?style=flat-square" alt="Three.js WebGL" />
    <img src="https://img.shields.io/badge/3D_Model-3.82_MB-4b7a5e?style=flat-square" alt="3D 模型体积 3.82 MB" />
    <img src="https://img.shields.io/badge/Offline-file%3A%2F%2F-5c7c66?style=flat-square" alt="支持 file:// 离线打开" />
    <a href="https://github.com/f3ngka0/hpsf-campus/stargazers"><img src="https://img.shields.io/github/stars/f3ngka0/hpsf-campus?style=flat-square&amp;color=b88a44" alt="GitHub Stars" /></a>
  </p>
  <p>
    <a href="https://f3ngka0.github.io/hpsf-campus/">在线访问</a> |
    <a href="#核心功能">核心功能</a> |
    <a href="#操作方式">操作方式</a> |
    <a href="#离线浏览与独立编辑">离线与编辑</a> |
    <a href="#静态部署与目录">部署说明</a>
  </p>
</div>


## 核心功能

**三维校园模型**：包含东校门、中山图书馆、东坡亭、东坡井、教学楼、办公楼、综合楼、实训楼、艺术楼、体育馆、露天舞台、运动场、宿舍与东坡湖等校园建筑与景观。

## 操作方式

### 桌面端

默认处于空中第一人称飞行（自由视角），点击左上角「漫步」按钮可切换到**第三人称漫步**（校园学生角色）。

| 操作 | 空中飞行（自由视角） | 第三人称漫步 |
| --- | --- | --- |
| 移动 | `WASD` 或方向键（按住 `Shift` 加速） | `WASD` 或方向键（按住 `Shift` 奔跑） |
| 上升 / 下降 | `空格` / `E` 上升，`Q` / `C` 下降 | — |
| 跳跃 | — | `空格`（按住可落地后连续起跳） |
| 旋转视角 | 鼠标左键拖动 | 鼠标左键拖动（环绕角色） |
| 平移 / 缩放 | 右键拖动平移，滚轮沿视线前后滑行 | 滚轮调整角色与镜头的距离（2.6–7.5 米） |
| 展开校园总览图 | 按 `M` 或点击雷达右下角展开按钮 | 同左 |
| 回正北 | 点击雷达顶部 `N` 按钮 | 同左 |
| 关闭浮层 / 卡片 | 按 `Esc` | 同左 |

### 移动端

自由视角参考《Minecraft》旁观者模式重写：单指拖动画面环顾，左下摇杆沿视线方向飞行。

| 操作 | 空中飞行（旁观者模式） | 第三人称漫步 |
| --- | --- | --- |
| 移动 | 左下摇杆朝视线方向飞行（前后含俯仰，左右平移） | 左下十字方向键（可斜向滑动，双击前进键奔跑） |
| 上下 | 右侧 `▲` / `▼` 升降按钮（中心显示当前高度） | — |
| 跳跃 | — | 右下圆形「跳跃」按钮（按住可落地后连续起跳） |
| 旋转视角 | 在画面上单指拖动环顾 | 在画面上单指拖动环顾（环绕角色） |
| 前后滑行 | 双指捏合沿视线前进 / 后退 | — |
| 定位地标 | 点击左上角雷达圆点、全屏总览图或 3D 建筑地标 | 同左 |

### 第三人称漫步说明

- 学生角色模型高 **1.68 米**，按校园建筑层高（约 3.5 米）与门廊、台阶比例归一化缩放。
- 角色使用待机、行走、奔跑三段循环动画，移动时会平滑转向行进方向；腾空时保持当前动画姿态，不再播放模型自带的多段跳跃/下落 IK 动画（避免落地后残留位移导致角色悬空或肢体拉伸）。
- 镜头位于角色后方约 4.8 米，遇到建筑、围墙或地形时会自动拉近并抬升，避免穿模。
- 角色脚下使用贴地柔和阴影；行走碰撞（墙面、栏杆、玻璃、水面）与落脚高度直接按当前渲染的三维模型实时判定，树冠枝叶与湖水不阻挡，跨过约 0.55 米以内的台阶会自动迈上，从高台边缘走出会自然下落。
- 围栏、桥栏、栏杆、扶手、女儿墙、矮墙与荷花池护岸只做侧面阻挡，不能踩上或跳跃翻越；花池、树池/树圈、花盆、石缸等抬高的种植槽整体（含沿口与内部土壤）也不可踩踏或翻越；角色不能走进水面。从俯瞰视角切入漫步或所选落点不安全时，会自动移到最近的可站立位置。
- 跳跃只做简单的竖直抛物线运动（约 0.78 米高），可边跳边前进。

## 模型署名

- 学生角色模型：**Stylized Character**，作者 **Zsky**，来源于 [Poly Pizza](https://poly.pizza/m/tVqkTeQhCO)，采用 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 许可。
- 仓库内 `models/student.glb` 为原始模型，`models/student.glb.js` 为供 `file://` 离线打开使用的 Base64 兼容包；许可与校验信息见 `models/student.LICENSE.md`。


