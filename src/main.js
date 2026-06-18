import * as THREE from 'three';
import { Timer } from 'three';
import GUI from 'lil-gui';
import { createScene } from './scene.js';
import { createEnvironment } from './env.js';
import { createParticles } from './particles.js';
import { HandTracker } from './handTracking.js';
import { GestureMapper } from './gestureMapper.js';
import { HandRotation } from './handRotation.js';
import { Overlay } from './overlay.js';
import { ensureFontsReady } from './textPoints.js';

const canvas = document.getElementById('scene');
const videoEl = document.getElementById('video');
const overlayCanvas = document.getElementById('overlay');
const hud = document.getElementById('hud');
const startBtn = document.getElementById('start-btn');
const statusEl = document.getElementById('status');
const camPreview = document.getElementById('cam-preview');

// ---- Three.js 场景 ----
const { renderer, scene, camera, controls } = createScene(canvas);
const env = createEnvironment(renderer);
scene.environment = env.envMap;

const PARTICLE_COUNT = 2000;
const TEXT = '姓名';

// ---- 手势 ----
const tracker = new HandTracker();
const mapper = new GestureMapper();
const handRotation = new HandRotation();
const overlay = new Overlay(overlayCanvas, videoEl);

// 粒子在字体就绪后创建（文字采样依赖字体），GUI 也随之构建
let particles = null;
const gui = new GUI({ title: '参数' });
gui.hide();

async function setupParticles() {
  // 等待字体就绪后再采样文字像素，避免“姓名”采样为空
  await ensureFontsReady();
  particles = createParticles(env.envMap, PARTICLE_COUNT, TEXT);
  scene.add(particles.mesh);
  buildGUI();
}

function buildGUI() {
  const u = particles.material.uniforms;
  const glassFolder = gui.addFolder('玻璃');
  glassFolder.add(u.uIor, 'value', 1.0, 2.4, 0.01).name('折射率 IOR');
  glassFolder.add(u.uDispersion, 'value', 0.0, 0.12, 0.001).name('色散');
  glassFolder.add(u.uFresnelPower, 'value', 0.5, 6.0, 0.1).name('Fresnel');
  glassFolder.add(u.uReflectivity, 'value', 0.0, 1.0, 0.01).name('反射');
  glassFolder.add(u.uTintStrength, 'value', 0.0, 1.0, 0.01).name('色调强度');

  const morphFolder = gui.addFolder('形态（拉开成字）');
  morphFolder.add(particles.state, 'morphStart', 0.5, 3.0, 0.05).name('起始缩放');
  morphFolder.add(particles.state, 'morphEnd', 1.0, 5.0, 0.05).name('成字缩放');
  morphFolder.add(particles.state, 'textSize', 0.5, 2.0, 0.05).name('文字尺寸');

  const rotFolder = gui.addFolder('单手旋转');
  rotFolder.add(handRotation, 'sensitivity', 1.0, 15.0, 0.5).name('灵敏度');
  rotFolder.add(handRotation, 'damping', 0.8, 0.99, 0.01).name('阻尼');
  rotFolder.add(handRotation, 'maxSpeed', 1.0, 10.0, 0.5).name('最大转速');

  const gestureFolder = gui.addFolder('手势映射');
  gestureFolder.add(mapper, 'minScale', 0.1, 1.0, 0.05).name('最小缩放');
  gestureFolder.add(mapper, 'maxScale', 1.0, 6.0, 0.1).name('最大缩放');
  gestureFolder.add(mapper, 'minDist', 0.02, 0.4, 0.01).name('靠拢距离');
  gestureFolder.add(mapper, 'maxDist', 0.4, 1.0, 0.01).name('张开距离');
  gestureFolder.add(mapper, 'smoothing', 0.02, 0.5, 0.01).name('平滑系数');

  const viewFolder = gui.addFolder('显示');
  const viewParams = { showOverlay: true, showCamera: true };
  viewFolder.add(viewParams, 'showOverlay').name('关键点骨架').onChange((v) => overlay.setVisible(v));
  viewFolder
    .add(viewParams, 'showCamera')
    .name('摄像头预览')
    .onChange((v) => camPreview.classList.toggle('hidden', !v));
}

// 立即开始创建粒子（不依赖摄像头授权，先让爱心球壳云显示）
setupParticles();

// 把摄像头错误翻译成可操作的中文提示
function describeCameraError(err) {
  const name = err?.name || '';
  switch (name) {
    case 'NotReadableError': // Timeout starting video source 常归于此
    case 'AbortError':
      return '无法启动摄像头：设备可能被其他程序（如视频会议、相机应用）占用。请关闭占用程序后重试。';
    case 'NotAllowedError':
    case 'SecurityError':
      return '摄像头权限被拒绝。请在浏览器地址栏允许摄像头权限后重试。';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return '未找到可用摄像头。请检查设备是否连接，然后重试。';
    default:
      return '启动失败：' + (err?.message || err) + '。请重试。';
  }
}

// ---- 启动流程 ----
let started = false;
startBtn.addEventListener('click', async () => {
  if (started) return;
  started = true;
  startBtn.disabled = true;
  try {
    statusEl.textContent = '正在加载手势模型…';
    await tracker.init();
    statusEl.textContent = '正在请求摄像头…';
    await tracker.startCamera(videoEl);
    overlay.resize();
    hud.classList.add('hidden');
    gui.show();
  } catch (err) {
    console.error(err);
    statusEl.textContent = describeCameraError(err);
    startBtn.disabled = false;
    started = false;
  }
});

// ---- 主循环 ----
const timer = new Timer();

function animate() {
  requestAnimationFrame(animate);
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);

  if (started && tracker.ready) {
    tracker.detect();
    mapper.setDistance(tracker.handsDistance);
    overlay.draw(tracker.result);
  }

  // 单手浮动 → 旋转球体（无单手输入时阻尼衰减）
  const rot = handRotation.update(
    started ? tracker.singleHand : null,
    dt,
  );

  const scale = mapper.update();
  if (particles) particles.update(dt, scale, rot);

  controls.update();
  renderer.render(scene, camera);
}

animate();
