import * as THREE from 'three';

/**
 * 程序化生成彩色渐变环境，并用 CubeCamera 烘焙进 WebGLCubeRenderTarget。
 * 返回的 CubeTexture 用作玻璃着色器的 samplerCube（折射 / 反射采样）。
 *
 * 零外部资源：渐变天空盒 + 几个彩色发光块，使折射出现丰富的色彩高光。
 */
export function createEnvironment(renderer) {
  // 离屏场景，仅用于烘焙环境
  const envScene = new THREE.Scene();

  // 渐变天空盒（内表面着色器）
  const skyGeo = new THREE.SphereGeometry(50, 32, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x1b2a55) },
      midColor: { value: new THREE.Color(0x3a2a6b) },
      bottomColor: { value: new THREE.Color(0x0a0c18) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      void main() {
        float h = vDir.y * 0.5 + 0.5; // 0..1
        vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.5, h));
        col = mix(col, topColor, smoothstep(0.5, 1.0, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // 彩色发光块：为折射提供高光与色彩层次
  const blobColors = [
    0x8ad7ff, 0xc4a7ff, 0xff9ed6, 0x9effc4, 0xffd28a, 0x7c8bff,
  ];
  const blobs = new THREE.Group();
  blobColors.forEach((c, i) => {
    const angle = (i / blobColors.length) * Math.PI * 2;
    const radius = 22;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(6, 24, 24),
      new THREE.MeshBasicMaterial({ color: c }),
    );
    mesh.position.set(
      Math.cos(angle) * radius,
      Math.sin(angle * 1.7) * 12,
      Math.sin(angle) * radius,
    );
    blobs.add(mesh);
  });
  envScene.add(blobs);

  // 烘焙到立方贴图
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const cubeCam = new THREE.CubeCamera(0.1, 100, cubeRT);
  cubeCam.position.set(0, 0, 0);
  cubeCam.update(renderer, envScene);

  return {
    envMap: cubeRT.texture,
    dispose() {
      skyGeo.dispose();
      skyMat.dispose();
      cubeRT.dispose();
      blobs.children.forEach((m) => {
        m.geometry.dispose();
        m.material.dispose();
      });
    },
  };
}
