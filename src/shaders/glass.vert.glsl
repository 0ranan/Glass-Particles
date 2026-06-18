// 玻璃折射 — 顶点着色器 (GLSL3 / WebGL2)
// InstancedMesh：position/normal 为局部坐标，instanceMatrix 为每实例变换。
// Three.js 自动注入：modelMatrix, viewMatrix, projectionMatrix, cameraPosition,
// instanceMatrix, position, normal。

out vec3 vWorldNormal;
out vec3 vViewDir;   // 由顶点指向相机（世界空间）

void main() {
  // 实例世界变换
  mat4 modelInstance = modelMatrix * instanceMatrix;
  vec4 worldPos = modelInstance * vec4(position, 1.0);

  // 世界空间法线（假设近似均匀缩放，用 mat3 即可）
  vWorldNormal = normalize(mat3(modelInstance) * normal);

  // 视线方向：从表面指向相机
  vViewDir = normalize(cameraPosition - worldPos.xyz);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
