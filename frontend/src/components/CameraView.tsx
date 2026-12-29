import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DrawingUtils, HandLandmarker } from "@mediapipe/tasks-vision";
import { HandTracker, INDEX_FINGER_TIP } from "../engine/handTracker";
import { classifyGrip, computeGripFeatures, FingerOnPen, GripStabilizer } from "../engine/gripDetector";
import "./CameraView.css";

const WIDTH = 640;
const HEIGHT = 480;

type Status = "loading" | "running" | "error";

export default function CameraView() {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const gripRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    const tracker = new HandTracker();
    const finger = new FingerOnPen();
    const gripStabilizer = new GripStabilizer();

    const ctx = canvasRef.current!.getContext("2d")!;
    const drawing = new DrawingUtils(ctx);

    let lastVideoTime = -1;
    let frames = 0;
    let fps = 0;
    let windowStart = performance.now();

    function loop() {
      const video = videoRef.current;
      if (!video) return;

      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const { landmarks, worldLandmarks, detectMs } = tracker.detect(video, performance.now());

        ctx.clearRect(0, 0, WIDTH, HEIGHT);
        if (landmarks) {
          drawing.drawConnectors(landmarks, HandLandmarker.HAND_CONNECTIONS, { color: "#00d4ff", lineWidth: 3 });
          drawing.drawLandmarks(landmarks, { color: "#ffffff", radius: 3 });
          drawing.drawLandmarks([landmarks[INDEX_FINGER_TIP]], { color: "#ff3b6b", radius: 8 });

          const f = computeGripFeatures(worldLandmarks ?? landmarks);
          const rawGrip = classifyGrip(f);
          const grip = gripStabilizer.update(rawGrip);
          let fingerOn = false;
          if (grip === "pen") fingerOn = finger.update(f);
          else finger.reset();

          if (gripRef.current) {
            gripRef.current.textContent =
              `grip: ${grip.toUpperCase()} (raw ${rawGrip})` +
              (grip === "pen" ? `  finger: ${fingerOn ? "ON ✏️" : "OFF"}` : "") + `\n` +
              `thumb↔index ${f.thumbIndex.toFixed(2)}\n` +
              `ext I ${f.indexExt.toFixed(2)}  M ${f.middleExt.toFixed(2)}  ` +
              `R ${f.ringExt.toFixed(2)}  P ${f.pinkyExt.toFixed(2)}`;
          }
        } else {
            finger.reset();
            gripStabilizer.reset();
            if (gripRef.current) gripRef.current.textContent = "grip: NONE";
          }

        frames++;
        const now = performance.now();
        if (now - windowStart >= 1000) {
          fps = (frames * 1000) / (now - windowStart);
          frames = 0;
          windowStart = now;
        }
        if (statsRef.current) {
          statsRef.current.textContent =
            `FPS ${fps.toFixed(0)} | detect ${detectMs.toFixed(1)} ms | hand: ${landmarks ? "yes" : "no"}`;
        }
      }
      rafId = requestAnimationFrame(loop);
    }

    async function start() {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { width: WIDTH, height: HEIGHT },
          audio: false,
        });
        if (cancelled) {
          s.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = s;

        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();

        await tracker.init();
        if (cancelled) {
          tracker.close();
          return;
        }

        setStatus("running");
        loop();
      } catch (err) {
        console.error(err);
        if (!cancelled) setStatus("error");
      }
    }

    start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((track) => track.stop());
      tracker.close();
    };
  }, []);

  return (
    <div className="camera-view">
      <video ref={videoRef} width={WIDTH} height={HEIGHT} playsInline muted />
      <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} />
      <div ref={statsRef} className="camera-stats" />
      <div ref={gripRef} className="camera-grip" />
      {status !== "running" && (
        <div className="camera-status">
          {t(status === "loading" ? "camera.loading" : "camera.error")}
        </div>
      )}
    </div>
  );
}