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
    this.singleHand = null; // 仅一只手时的掌心 {x,y}（归一化），否则 null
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

    // 用 ideal 约束让浏览器协商分辨率，避免精确分辨率不被支持时超时
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user',
      },
      audio: false,
    });
    videoEl.srcObject = stream;

    // 等待元数据就绪（带超时保护，避免事件不触发时永久挂起）
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('视频元数据加载超时（摄像头可能被占用或无响应）'));
      }, 10000);

      const onReady = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('视频元素加载失败'));
      };
      const cleanup = () => {
        clearTimeout(timer);
        videoEl.removeEventListener('loadedmetadata', onReady);
        videoEl.removeEventListener('error', onError);
      };

      videoEl.addEventListener('loadedmetadata', onReady);
      videoEl.addEventListener('error', onError);

      // 若元数据已就绪则立即继续
      if (videoEl.readyState >= 1) onReady();
    });

    // 显式 await 播放，捕获自动播放被拒等情况
    try {
      await videoEl.play();
    } catch (err) {
      // 播放失败不致命，检测循环会在 readyState 就绪后继续
      console.warn('video.play() 被拒绝或失败:', err);
    }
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

    const n = res.landmarks ? res.landmarks.length : 0;
    if (n >= 2) {
      // 双手：计算掌心距离（缩放/成字用），单手位置清空
      const a = palmCenter(res.landmarks[0]);
      const b = palmCenter(res.landmarks[1]);
      this.handsDistance = Math.hypot(a.x - b.x, a.y - b.y);
      this.singleHand = null;
    } else if (n === 1) {
      // 单手：输出掌心位置（旋转用），距离保持上一值
      this.singleHand = palmCenter(res.landmarks[0]);
      this.handsDistance = null;
    } else {
      // 无手
      this.handsDistance = null;
      this.singleHand = null;
    }
  }

  dispose() {
    if (this.video?.srcObject) {
      this.video.srcObject.getTracks().forEach((t) => t.stop());
    }
    this.landmarker?.close();
  }
}
