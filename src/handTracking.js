import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const WASM_PATH =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// 掌心估计用的关键点（手腕 + 各指根）
const PALM_IDS = [0, 5, 9, 13, 17];

/**
 * 计算单手掌心（归一化坐标 0..1）。
 */
function palmCenter(landmarks) {
  let x = 0;
  let y = 0;
  for (const id of PALM_IDS) {
    x += landmarks[id].x;
    y += landmarks[id].y;
  }
  return { x: x / PALM_IDS.length, y: y / PALM_IDS.length };
}

export class HandTracker {
  constructor() {
    this.landmarker = null;
    this.video = null;
    this.lastVideoTime = -1;
    this.result = null; // 最近一次检测结果（含 landmarks）
    this.handsDistance = null; // 双手掌心距离（归一化），单/无手时为 null
    this.ready = false;
  }

  /** 加载 MediaPipe 模型（首次需联网）。 */
  async init() {
    const vision = await FilesetResolver.forVisionTasks(WASM_PATH);
    this.landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_PATH,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 2,
    });
    this.ready = true;
  }

  /** 开启摄像头并把流绑定到 video 元素。 */
  async startCamera(videoEl) {
    this.video = videoEl;
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 720, facingMode: 'user' },
      audio: false,
    });
    videoEl.srcObject = stream;
    await new Promise((resolve) => {
      videoEl.onloadedmetadata = () => {
        videoEl.play();
        resolve();
      };
    });
  }

  /**
   * 每帧调用：在 video 时间变化时推理，更新 result 与 handsDistance。
   */
  detect() {
    if (!this.ready || !this.video) return;
    // video 尚未就绪（无有效帧/尺寸）时跳过，避免 MediaPipe ROI 为 0 报错
    if (
      this.video.readyState < 2 ||
      this.video.videoWidth === 0 ||
      this.video.videoHeight === 0
    ) {
      return;
    }
    if (this.video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = this.video.currentTime;

    let res;
    try {
      res = this.landmarker.detectForVideo(this.video, performance.now());
    } catch (err) {
      // 单帧推理异常（如 GPU 上下文丢失/时间戳问题）不应中断渲染循环
      console.warn('detectForVideo failed for this frame:', err);
      return;
    }
    this.result = res;

    if (res.landmarks && res.landmarks.length >= 2) {
      const a = palmCenter(res.landmarks[0]);
      const b = palmCenter(res.landmarks[1]);
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      this.handsDistance = Math.hypot(dx, dy);
    } else {
      this.handsDistance = null; // 不足两只手：保持上一值由 mapper 处理
    }
  }

  dispose() {
    if (this.video?.srcObject) {
      this.video.srcObject.getTracks().forEach((t) => t.stop());
    }
    this.landmarker?.close();
  }
}
