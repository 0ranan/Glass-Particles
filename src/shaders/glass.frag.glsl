// 玻璃折射 — 片元着色器 (GLSL3 / WebGL2)
// 色散：对 R/G/B 用三个略不同的 IOR 各做一次 refract() 并采样环境立方贴图。
// 反射：reflect() 采样环境。Schlick Fresnel 按视角混合折射/反射。

precision highp float;

uniform samplerCube uEnvMap;
uniform float uIor;            // 基础折射率 (玻璃 ~1.45)
uniform float uDispersion;     // 色散强度（R/G/B 之间的 IOR 偏移）
uniform float uFresnelPower;   // Fresnel 指数
uniform float uReflectivity;   // 反射上限混合
uniform vec3  uTint;           // 玻璃色调
uniform float uTintStrength;

in vec3 vWorldNormal;
in vec3 vViewDir;

out vec4 fragColor;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(vViewDir);

  // 入射方向（从相机指向表面）= -V
  vec3 I = -V;

  // 折射率比 (空气 -> 玻璃)，色散对三个通道偏移
  float iorR = 1.0 / (uIor - uDispersion);
  float iorG = 1.0 / (uIor);
  float iorB = 1.0 / (uIor + uDispersion);

  vec3 refractR = refract(I, N, iorR);
  vec3 refractG = refract(I, N, iorG);
  vec3 refractB = refract(I, N, iorB);

  // 分通道采样，合成色散后的折射颜色
  vec3 refrColor;
  refrColor.r = texture(uEnvMap, refractR).r;
  refrColor.g = texture(uEnvMap, refractG).g;
  refrColor.b = texture(uEnvMap, refractB).b;

  // 反射
  vec3 reflDir = reflect(I, N);
  vec3 reflColor = texture(uEnvMap, reflDir).rgb;

  // Schlick Fresnel
  float cosTheta = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - cosTheta, uFresnelPower);
  fresnel = mix(0.04, uReflectivity, fresnel);

  // 折射与反射混合
  vec3 color = mix(refrColor, reflColor, fresnel);

  // 玻璃色调
  color = mix(color, color * uTint, uTintStrength);

  // 边缘亮边增强玻璃感
  color += pow(1.0 - cosTheta, 5.0) * 0.3;

  // 线性 -> sRGB（GLSL3 自定义输出，手动转换以兼容自定义输出变量名）
  vec3 srgb = mix(
    color * 12.92,
    1.055 * pow(max(color, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
    step(0.0031308, color)
  );

  fragColor = vec4(srgb, 1.0);
}
