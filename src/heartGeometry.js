import * as THREE from 'three';

/**
 * 生成有体积的玻璃爱心几何体。
 * 使用经典爱心参数方程构建 2D 轮廓 → THREE.Shape → ExtrudeGeometry（带斜角）。
 * 几何体居中并归一化到约单位尺寸，便于被实例矩阵的 scale 直接缩放。
 */
export function createHeartGeometry() {
  const shape = new THREE.Shape();

  // 爱心参数方程: x = 16 sin^3 t, y = 13 cos t - 5 cos2t - 2 cos3t - cos4t
  const SEGMENTS = 80;
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = (i / SEGMENTS) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 6, // 拉伸厚度（与轮廓尺度 ~16 同量级，保留体积感）
    bevelEnabled: true,
    bevelThickness: 2,
    bevelSize: 1.5,
    bevelSegments: 3,
    curveSegments: 12,
  });

  // 居中
  geometry.center();

  // 归一化到约单位尺寸（最大跨度 ≈ 1），使实例 scale 含义与原球一致
  geometry.computeBoundingBox();
  const size = new THREE.Vector3();
  geometry.boundingBox.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z);
  geometry.scale(1 / maxDim, 1 / maxDim, 1 / maxDim);

  // 爱心参数方程的 y 轴是尖朝下的标准朝向，无需翻转
  geometry.computeVertexNormals();

  return geometry;
}
