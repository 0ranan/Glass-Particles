/**
 * 用隐藏的 2D canvas 绘制文字，扫描不透明像素生成点集，
 * 作为粒子组成文字时的目标位置。
 *
 * 坐标系转换：canvas 原点左上、Y 向下 → 3D 居中、Y 向上。
 */

const FONT_STACK = '"Microsoft YaHei","SimHei","PingFang SC",sans-serif';

/**
 * 等待字体就绪，避免首帧字体未加载导致采样为空。
 */
export async function ensureFontsReady() {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      /* 忽略 */
    }
  }
}

/**
 * @param {string} text   要采样的文字（如 "姓名"）
 * @param {number} count  需要的点数（与粒子数一致）
 * @param {object} [opts]
 * @param {number} [opts.worldWidth] 文字在 3D 中的目标宽度（世界单位）
 * @param {number} [opts.depth]      文字的随机厚度（Z 抖动）
 * @returns {Float32Array} 长度 count*3 的目标坐标
 */
export function sampleTextPoints(text, count, opts = {}) {
  const worldWidth = opts.worldWidth ?? 6.0;
  const depth = opts.depth ?? 0.25;

  // 离屏画布
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 自适应字号：先按估计字号绘制，必要时按测量宽度回缩
  let fontSize = Math.floor(H * 0.7);
  ctx.font = `bold ${fontSize}px ${FONT_STACK}`;
  const measured = ctx.measureText(text).width;
  const maxTextWidth = W * 0.9;
  if (measured > maxTextWidth) {
    fontSize = Math.floor(fontSize * (maxTextWidth / measured));
    ctx.font = `bold ${fontSize}px ${FONT_STACK}`;
  }
  ctx.fillText(text, W / 2, H / 2);

  // 扫描不透明像素
  const img = ctx.getImageData(0, 0, W, H).data;
  const hits = [];
  const STEP = 2; // 采样步长，降低候选点数量
  for (let y = 0; y < H; y += STEP) {
    for (let x = 0; x < W; x += STEP) {
      const alpha = img[(y * W + x) * 4 + 3];
      if (alpha > 128) hits.push(x, y);
    }
  }

  const out = new Float32Array(count * 3);
  const hitCount = hits.length / 2;

  // 兜底：没有命中像素（字体异常等），返回原点附近的小随机分布
  if (hitCount === 0) {
    for (let i = 0; i < count; i++) {
      out[i * 3] = (Math.random() - 0.5) * worldWidth;
      out[i * 3 + 1] = (Math.random() - 0.5) * worldWidth * 0.4;
      out[i * 3 + 2] = (Math.random() - 0.5) * depth;
    }
    return out;
  }

  // 像素 → 世界坐标的缩放：让文字宽度等于 worldWidth
  const scale = worldWidth / W;

  for (let i = 0; i < count; i++) {
    // 从命中像素中随机抽取（点数通常多于像素，允许重复以填满）
    const idx = (Math.floor(Math.random() * hitCount)) * 2;
    const px = hits[idx];
    const py = hits[idx + 1];

    // 居中 + Y 翻转 + 子像素抖动（避免完全重合）
    const jitter = STEP * 0.5;
    const wx = (px - W / 2 + (Math.random() - 0.5) * jitter) * scale;
    const wy = -(py - H / 2 + (Math.random() - 0.5) * jitter) * scale;
    const wz = (Math.random() - 0.5) * depth;

    out[i * 3] = wx;
    out[i * 3 + 1] = wy;
    out[i * 3 + 2] = wz;
  }

  return out;
}
