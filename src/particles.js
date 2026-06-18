import * as THREE from 'three';
import { createGlassMaterial } from './glassMaterial.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _axis = new THREE.Vector3();

/**
 * 玻璃球粒子系统：InstancedMesh + 玻璃折射 ShaderMaterial。
 * - 球壳/星系随机布局，记录每实例基础位置与动画参数
 * - update(dt, gestureScale)：整体缓慢自转 + 各自噪声漂移 + 手势缩放
 */
export function createParticles(envMap, count = 2000) {
  const geometry = new THREE.IcosahedronGeometry(1, 1); // 低面球
  const material = createGlassMaterial(envMap);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // 每实例数据
  const basePos = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count); // 漂移相位
  const driftFreq = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // 球壳分布：半径在 [1.5, 4.5] 之间，带一点厚度
    const r = 1.5 + Math.pow(Math.random(), 0.5) * 3.0;
    const theta = Math.acos(2 * Math.random() - 1);
    const phi = Math.random() * Math.PI * 2;

    const x = r * Math.sin(theta) * Math.cos(phi);
    const y = r * Math.sin(theta) * Math.sin(phi);
    const z = r * Math.cos(theta);

    basePos[i * 3] = x;
    basePos[i * 3 + 1] = y;
    basePos[i * 3 + 2] = z;

    sizes[i] = 0.03 + Math.random() * 0.07; // 小球半径
    phases[i] = Math.random() * Math.PI * 2;
    driftFreq[i] = 0.3 + Math.random() * 0.7;
  }

  // 当前整体缩放（由手势驱动，外部传入），自转角度
  const state = {
    spin: 0,
    gestureScale: 1,
  };

  function update(dt, gestureScale) {
    state.spin += dt * 0.15;
    state.gestureScale = gestureScale;

    const cs = Math.cos(state.spin);
    const sn = Math.sin(state.spin);
    const t = performance.now() * 0.001;

    for (let i = 0; i < count; i++) {
      let bx = basePos[i * 3];
      let by = basePos[i * 3 + 1];
      let bz = basePos[i * 3 + 2];

      // 噪声漂移（轻量正弦扰动，避免引入噪声库）
      const f = driftFreq[i];
      const ph = phases[i];
      const drift = 0.15;
      bx += Math.sin(t * f + ph) * drift;
      by += Math.cos(t * f * 1.3 + ph) * drift;
      bz += Math.sin(t * f * 0.7 + ph * 1.7) * drift;

      // 绕 Y 轴整体自转
      const rx = bx * cs - bz * sn;
      const rz = bx * sn + bz * cs;

      // 手势缩放：作用于整团粒子的展开半径
      _pos.set(rx * gestureScale, by * gestureScale, rz * gestureScale);

      // 每个球自身也随手势略微变大
      const s = sizes[i] * (0.8 + gestureScale * 0.3);
      _scl.set(s, s, s);

      // 让每个球缓慢自转一点，折射高光更灵动
      _axis.set(0.3, 1.0, 0.2).normalize();
      _q.setFromAxisAngle(_axis, t * f * 0.5 + ph);

      _m.compose(_pos, _q, _scl);
      mesh.setMatrixAt(i, _m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return { mesh, material, update, dispose, count };
}
