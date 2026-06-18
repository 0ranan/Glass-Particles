import * as THREE from 'three';
import { Timer } from 'three';
import GUI from 'lil-gui';
import { createScene } from './scene.js';
import { createEnvironment } from './env.js';
import { createParticles } from './particles.js';
import { HandTracker } from './handTracking.js';
import { GestureMapper } from './gestureMapper.js';
import { Overlay } from './overlay.js';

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
const particles = createParticles(env.envMap, PARTICLE_COUNT);
scene.add(particles.mesh);

// ---- 手势 ----
const tracker = new HandTracker();
const mapper = new GestureMapper();
const overlay = new Overlay(overlayCanvas, videoEl);

// ---- GUI ----
const gui = new GUI({ title: '参数' });
const u = particles.material.uniforms;
const glassFolder = gui.addFolder('玻璃');
glassFolder.add(u.uIor, 'value', 1.0, 2.4, 0.01).name('折射率 IOR');
glassFolder.add(u.uDispersion, 'value', 0.0, 0.12, 0.001).name('色散');
glassFolder.add(u.uFresnelPower, 'value', 0.5, 6.0, 0.1).name('Fresnel');
glassFolder.add(u.uReflectivity, 'value', 0.0, 1.0, 0.01).name('反射');
glassFolder.add(u.uTintStrength, 'value', 0.0, 1.0, 0.01).name('色调强度');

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
gui.hide(); // 启动后再显示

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
    statusEl.textContent = '启动失败：' + (err?.message || err);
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

  const scale = mapper.update();
  particles.update(dt, scale);

  controls.update();
  renderer.render(scene, camera);
}

animate();
