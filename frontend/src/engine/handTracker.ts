import { FilesetResolver, HandLandmarker, type Landmark, type NormalizedLandmark } from "@mediapipe/tasks-vision";

// Must match the installed version (npm ls @mediapipe/tasks-vision)
const MEDIAPIPE_VERSION = "1.4.0";
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export const INDEX_FINGER_TIP = 8;

export type HandResult = {
  landmarks: NormalizedLandmark[] | null; // 2D screen positions (for drawing)
  worldLandmarks: Landmark[] | null;      // 3D positions in meters (for grip features)
  detectMs: number;
};

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private lastTimestamp = -1;

  async init(): Promise<void> {
    const vision = await FilesetResolver.forVisionTasks(WASM_URL);
    this.landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
      runningMode: "VIDEO",
      numHands: 1,
    });
  }

  detect(video: HTMLVideoElement, timestamp: number): HandResult {
    if (!this.landmarker) throw new Error("HandTracker not initialized");
    // MediaPipe requires strictly increasing timestamps
    const ts = timestamp <= this.lastTimestamp ? this.lastTimestamp + 1 : timestamp;
    this.lastTimestamp = ts;

    const t0 = performance.now();
    const result = this.landmarker.detectForVideo(video, ts);
    return {
      landmarks: result.landmarks[0] ?? null,
      worldLandmarks: result.worldLandmarks[0] ?? null,
      detectMs: performance.now() - t0,
    };
  }

  close(): void {
    this.landmarker?.close();
    this.landmarker = null;
  }
}