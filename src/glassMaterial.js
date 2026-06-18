import * as THREE from 'three';
import vertexShader from './shaders/glass.vert.glsl';
import fragmentShader from './shaders/glass.frag.glsl';

/**
 * 创建玻璃折射 ShaderMaterial。
 * 使用 GLSL3 (WebGL2)，配合 InstancedMesh。
 */
export function createGlassMaterial(envMap) {
  const uniforms = {
    uEnvMap: { value: envMap },
    uIor: { value: 1.45 },
    uDispersion: { value: 0.035 },
    uFresnelPower: { value: 2.5 },
    uReflectivity: { value: 0.9 },
    uTint: { value: new THREE.Color(0xbfe9ff) },
    uTintStrength: { value: 0.25 },
  };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader,
    fragmentShader,
  });

  return material;
}
