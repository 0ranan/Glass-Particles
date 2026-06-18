# Glass Particles · 双手手势交互

实时交互式 3D 玻璃粒子系统：通过摄像头追踪**双手张合**控制粒子缩放，粒子使用自定义 `ShaderMaterial` 实现**玻璃折射**（色散 + 菲涅尔反射）效果。

- **双手分开** → 粒子云放大
- **双手靠拢** → 粒子云缩小

基于 [Three.js](https://threejs.org/) + [MediaPipe Tasks Vision](https://developers.google.com/mediapipe) 构建。

## 功能特性

- **手势追踪**：MediaPipe `HandLandmarker`（双手、VIDEO 模式、GPU 加速），计算两掌心归一化距离驱动缩放
- **玻璃折射着色器**：GLSL3 自定义着色器，R/G/B 三个折射率实现色散，`reflect()` + Schlick 菲涅尔混合反射/折射，叠加玻璃色调与边缘亮边
- **粒子系统**：`InstancedMesh` 2000 个低面玻璃球，球壳布局 + 整体自转 + 噪声漂移 + 手势缩放
- **程序化环境**：渐变天空盒 + 彩色发光块用 `CubeCamera` 烘焙成立方贴图供折射采样，**零外部资源**
- **交互辅助**：摄像头预览 + 21 关键点骨架叠加、OrbitControls 鼠标查看、lil-gui 实时调参

## 技术栈

| 依赖 | 版本 | 用途 |
| --- | --- | --- |
| `three` | 0.184.0 | 3D 渲染、InstancedMesh、ShaderMaterial |
| `@mediapipe/tasks-vision` | 0.10.35 | HandLandmarker 手部关键点检测 |
| `lil-gui` | 0.21.0 | 实时参数调试面板 |
| `vite` | 8.0.16 | 开发服务器与构建 |
| `vite-plugin-glsl` | 1.6.0 | 以字符串方式导入 `.glsl` 着色器 |

## 快速开始

```bash
npm install
npm run dev
```

浏览器自动打开 `http://localhost:5173` → 点击「启动摄像头」授权 → 双手分合控制粒子缩放。

> 注意：`getUserMedia` 需要安全上下文，开发环境的 `localhost` 满足要求；部署到其他主机需使用 HTTPS。MediaPipe 的 wasm 与模型默认通过 CDN 加载，首次运行需联网。

## 可用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器（HMR） |
| `npm run build` | 生产构建，输出到 `dist/` |
| `npm run preview` | 本地预览生产构建 |

## 项目结构

```
src/
├── main.js            # 主入口：编排模块 + lil-gui + rAF 主循环
├── scene.js           # 渲染器 / 相机 / 灯光 / OrbitControls / resize
├── env.js             # 程序化渐变环境 → CubeCamera 烘焙立方贴图
├── glassMaterial.js   # 玻璃折射 ShaderMaterial 工厂 (GLSL3)
├── particles.js       # InstancedMesh 玻璃球粒子系统
├── handTracking.js    # MediaPipe HandLandmarker + 摄像头 + 手势量计算
├── gestureMapper.js   # 距离 → 平滑 → 缩放映射
├── overlay.js         # 摄像头预览 + 关键点骨架绘制
├── style.css
└── shaders/
    ├── glass.vert.glsl
    └── glass.frag.glsl
```

## 工作原理

1. `main.js` 构建场景与环境，`createParticles(env.envMap)` 让玻璃着色器采样烘焙好的立方贴图
2. 点击启动：`tracker.init()` → `tracker.startCamera(video)` → 显示 GUI
3. 每帧循环：
   ```
   detect() → setDistance() → update()(平滑) → particles.update(dt, scale) → render → overlay.draw()
   ```

### 手势 → 缩放映射

- 掌心 = 关键点 `[0,5,9,13,17]` 均值
- `handsDistance` = 两掌心二维欧氏距离（归一化 0–1）
- 映射 `[minDist, maxDist] → [minScale, maxScale]`（默认 0.1–0.7 → 0.3×–3×），再做指数平滑

### 玻璃折射

- 顶点着色器：`modelMatrix * instanceMatrix` 求世界坐标/法线/视线方向
- 片元着色器：三个略不同的 IOR 各做 `refract()` 并分通道采样立方贴图（色散）；`reflect()` 采样反射；Schlick 菲涅尔按视角混合；叠加色调与边缘高光

可在 lil-gui 面板实时调整：折射率 IOR、色散、Fresnel、反射、色调强度、缩放区间、平滑系数、显隐选项。

## 实现注意事项

- **GLSL3 输出色彩空间**：使用 `THREE.GLSL3` 时片元输出为自定义 `out vec4 fragColor`，`#include <colorspace_fragment>`（依赖 `gl_FragColor`）无法编译，因此着色器内手写 linear→sRGB 转换
- **Timer**：r184 中 `THREE.Clock` 已弃用，改用从 `three` 主包导出的 `Timer`
- **MediaPipe 健壮性**：视频未就绪时 `detectForVideo` 会因 ROI 为 0 报错，已用 `readyState/videoWidth/videoHeight` 守卫并包裹 try/catch，避免单帧异常中断渲染
- **手势映射防御**：`minDist`/`maxDist` 滑块可能重叠，已规范化并对分母兜底，避免 NaN 污染实例矩阵

## 浏览器要求

支持 WebGL2 与 `getUserMedia` 的现代浏览器（Chrome / Edge / Firefox / Safari 较新版本），需要可用摄像头。

## License

MIT
