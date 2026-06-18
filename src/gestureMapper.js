/**
 * 把双手归一化距离映射为粒子缩放值。
 * 流程：clamp(距离) → 线性映射到 [minScale, maxScale] → 指数平滑抗抖动。
 * 当 distance 为 null（不足两只手）时，保持上一目标值。
 */
export class GestureMapper {
  constructor(opts = {}) {
    this.minDist = opts.minDist ?? 0.1; // 双手靠拢时的归一化距离
    this.maxDist = opts.maxDist ?? 0.7; // 双手张开时的归一化距离
    this.minScale = opts.minScale ?? 0.3;
    this.maxScale = opts.maxScale ?? 3.0;
    this.smoothing = opts.smoothing ?? 0.12; // 0..1，越小越平滑

    this.targetScale = 1.0;
    this.currentScale = 1.0;
  }

  /** 由原始距离更新目标缩放（distance 可能为 null）。 */
  setDistance(distance) {
    if (distance == null) return; // 保持上一目标
    // 防御 minDist >= maxDist（GUI 滑块可能重叠）导致除零/NaN 或反向映射
    const lo = Math.min(this.minDist, this.maxDist);
    const hi = Math.max(this.minDist, this.maxDist);
    const span = Math.max(hi - lo, 1e-3);
    const clamped = Math.min(Math.max(distance, lo), hi);
    const t = (clamped - lo) / span;
    this.targetScale = this.minScale + t * (this.maxScale - this.minScale);
  }

  /** 每帧推进平滑，返回当前缩放。 */
  update() {
    this.currentScale +=
      (this.targetScale - this.currentScale) * this.smoothing;
    return this.currentScale;
  }
}
