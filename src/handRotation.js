/**
 * 单手浮动 → 球体旋转控制。
 *
 * 思路：仅检测到一只手时，用掌心在屏幕上的帧间位移（移动速度）注入角速度，
 * 绕 Y 轴（水平移动）和 X 轴（垂直移动）旋转；无单手输入时角速度带阻尼衰减，
 * 旋转平滑减速到停止。返回累积的旋转角 { rotX, rotY } 供粒子系统使用。
 */
export class HandRotation {
  constructor(opts = {}) {
    this.sensitivity = opts.sensitivity ?? 6.0; // 位移→角速度增益
    this.damping = opts.damping ?? 0.92; // 角速度每帧衰减系数 (0..1)
    this.maxSpeed = opts.maxSpeed ?? 4.0; // 角速度上限 (rad/s)

    this.rotX = 0;
    this.rotY = 0;
    this.velX = 0; // 绕 X 轴角速度
    this.velY = 0; // 绕 Y 轴角速度
    this._prev = null; // 上一帧掌心 {x,y}
  }

  /**
   * @param {{x:number,y:number}|null} hand 单手掌心（归一化），无单手时传 null
   * @param {number} dt 帧间隔（秒）
   */
  update(hand, dt) {
    if (hand && this._prev) {
      // 帧间位移（归一化）。x 取负以匹配镜像预览的直觉方向。
      const dx = -(hand.x - this._prev.x);
      const dy = hand.y - this._prev.y;

      // 位移注入角速度：水平移动绕 Y 轴，垂直移动绕 X 轴
      this.velY += dx * this.sensitivity;
      this.velX += dy * this.sensitivity;
    }
    this._prev = hand ? { x: hand.x, y: hand.y } : null;

    // 限速
    this.velX = clamp(this.velX, -this.maxSpeed, this.maxSpeed);
    this.velY = clamp(this.velY, -this.maxSpeed, this.maxSpeed);

    // 累积旋转
    this.rotX += this.velX * dt;
    this.rotY += this.velY * dt;

    // 阻尼衰减（与帧率无关的近似）
    const d = Math.pow(this.damping, dt * 60);
    this.velX *= d;
    this.velY *= d;

    return { rotX: this.rotX, rotY: this.rotY };
  }
}

function clamp(v, lo, hi) {
  return Math.min(Math.max(v, lo), hi);
}
