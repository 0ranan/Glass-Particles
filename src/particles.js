import * as THREE from 'three';
import { createGlassMaterial } from './glassMaterial.js';
import { createHeartGeometry } from './heartGeometry.js';
import { sampleTextPoints } from './textPoints.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qShell = new THREE.Quaternion();
const _qText = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _axis = new THREE.Vector3();

// 文字态时爱心大致正对相机（朝 +Z），由该四元数表示（无旋转）
_qText.identity();

function smoothstep(a, b, x) {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * 玻璃爱心粒子系统：InstancedMesh + 玻璃折射 ShaderMaterial。
 * 两种形态按手势缩放连续过渡：
 *  - 球壳云（morph=0）：随机球壳分布 + 整体自转 + 噪声漂移
 *  - 文字“姓名”（morph=1）：粒子汇聚到文字像素采样目标点，基本静止
 * morph 由 gestureScale 在 [morphStart, morphEnd] 区间 smoothstep 得到。
 */
export function createParticles(envMap, count = 2000, text = '姓名') {
  const geometry = createHeartGeometry();
  const material = createGlassMaterial(envMap);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // 每实例数据
  const basePos = new Float32Array(count * 3); // 球壳目标
  const textPos = sampleTextPoints(text, count); // 文字目标
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const driftFreq = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // 球壳分布：半径在 [1.5, 4.5] 之间
    const r = 1.5 + Math.pow(Math.random(), 0.5) * 3.0;
    const theta = Math.acos(2 * Math.random() - 1);
    const phi = Math.random() * Math.PI * 2;

    basePos[i * 3] = r * Math.sin(theta) * Math.cos(phi);
    basePos[i * 3 + 1] = r * Math.sin(theta) * Math.sin(phi);
    basePos[i * 3 + 2] = r * Math.cos(theta);

    sizes[i] = 0.05 + Math.random() * 0.08; // 爱心尺寸
    phases[i] = Math.random() * Math.PI * 2;
    driftFreq[i] = 0.3 + Math.random() * 0.7;
  }

  const state = {
    spin: 0,
    // 形态阈值：gestureScale 在该区间内从球壳过渡到文字
    morphStart: 1.2,
    morphEnd: 2.6,
    textSize: 1.0, // 文字整体尺寸倍数
  };

  function update(dt, gestureScale, handRot = null) {
    state.spin += dt * 0.15;

    // 形态混合系数：0=球壳云，1=文字
    const morph = smoothstep(state.morphStart, state.morphEnd, gestureScale);

    const cs = Math.cos(state.spin);
    const sn = Math.sin(state.spin);
    const t = performance.now() * 0.001;

    // 球壳态整体缩放（文字态不参与位置缩放，保证可读）
    const shellScale = gestureScale;

    // 单手浮动旋转：随 morph 减弱（文字态不转，保持可读）
    const rotInfluence = 1 - morph;
    const rotY = handRot ? handRot.rotY * rotInfluence : 0;
    const rotX = handRot ? handRot.rotX * rotInfluence : 0;
    const cyH = Math.cos(rotY);
    const syH = Math.sin(rotY);
    const cxH = Math.cos(rotX);
    const sxH = Math.sin(rotX);

    for (let i = 0; i < count; i++) {
      const f = driftFreq[i];
      const ph = phases[i];

      // --- 球壳态位置 ---
      let bx = basePos[i * 3];
      let by = basePos[i * 3 + 1];
      let bz = basePos[i * 3 + 2];

      const drift = 0.15 * (1 - morph); // 文字态减弱漂移
      bx += Math.sin(t * f + ph) * drift;
      by += Math.cos(t * f * 1.3 + ph) * drift;
      bz += Math.sin(t * f * 0.7 + ph * 1.7) * drift;

      // 绕 Y 轴整体自转（文字态减弱）
      const spinAmt = 1 - morph;
      let rx = bx * (cs * spinAmt + (1 - spinAmt)) - bz * sn * spinAmt;
      let ry = by;
      let rz = bx * sn * spinAmt + bz * (cs * spinAmt + (1 - spinAmt));

      // 单手浮动旋转：先绕 Y（水平移动），再绕 X（垂直移动）
      const rx2 = rx * cyH + rz * syH;
      const rz2 = -rx * syH + rz * cyH;
      rx = rx2;
      rz = rz2;
      const ry3 = ry * cxH - rz * sxH;
      const rz3 = ry * sxH + rz * cxH;
      ry = ry3;
      rz = rz3;

      const shellX = rx * shellScale;
      const shellY = ry * shellScale;
      const shellZ = rz * shellScale;

      // --- 文字态位置 ---
      const tx = textPos[i * 3] * state.textSize;
      const ty = textPos[i * 3 + 1] * state.textSize;
      const tz = textPos[i * 3 + 2] * state.textSize;

      // 形态插值
      _pos.set(
        shellX + (tx - shellX) * morph,
        shellY + (ty - shellY) * morph,
        shellZ + (tz - shellZ) * morph,
      );

      // 爱心尺寸：球壳态随手势略增大；文字态稍微缩小让笔画清晰
      const sShell = sizes[i] * (0.8 + gestureScale * 0.3);
      const sText = sizes[i] * 0.9;
      const s = sShell + (sText - sShell) * morph;
      _scl.set(s, s, s);

      // 朝向：球壳态各自自转；文字态趋于正对相机
      _axis.set(0.3, 1.0, 0.2).normalize();
      _qShell.setFromAxisAngle(_axis, t * f * 0.5 + ph);
      _q.copy(_qShell).slerp(_qText, morph);

      _m.compose(_pos, _q, _scl);
      mesh.setMatrixAt(i, _m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return { mesh, material, update, dispose, count, state };
}
