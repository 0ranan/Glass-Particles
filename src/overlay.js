// 手部连接（MediaPipe 21 关键点拓扑）
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], // 拇指
  [0, 5], [5, 6], [6, 7], [7, 8], // 食指
  [5, 9], [9, 10], [10, 11], [11, 12], // 中指
  [9, 13], [13, 14], [14, 15], [15, 16], // 无名指
  [13, 17], [17, 18], [18, 19], [19, 20], // 小指
  [0, 17], // 掌根
];

/**
 * 在 overlay canvas 上绘制关键点骨架（调试反馈）。
 * 注意：CSS 已对预览做镜像，这里按归一化坐标直接绘制即可。
 */
export class Overlay {
  constructor(canvas, video) {
    this.canvas = canvas;
    this.video = video;
    this.ctx = canvas.getContext('2d');
    this.visible = true;
  }

  resize() {
    this.canvas.width = this.video.videoWidth || 640;
    this.canvas.height = this.video.videoHeight || 480;
  }

  draw(result) {
    const { ctx, canvas } = this;
    if (canvas.width !== (this.video.videoWidth || 640)) this.resize();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!this.visible || !result?.landmarks) return;

    const w = canvas.width;
    const h = canvas.height;

    for (const lm of result.landmarks) {
      // 连接线
      ctx.strokeStyle = 'rgba(138, 215, 255, 0.85)';
      ctx.lineWidth = 3;
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(lm[a].x * w, lm[a].y * h);
        ctx.lineTo(lm[b].x * w, lm[b].y * h);
        ctx.stroke();
      }
      // 关键点
      ctx.fillStyle = 'rgba(255, 158, 214, 0.95)';
      for (const p of lm) {
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  setVisible(v) {
    this.visible = v;
    if (!v) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
