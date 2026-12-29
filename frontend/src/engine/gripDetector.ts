export type Grip = "pen" | "open" | "fist" | "other";

export type GripFeatures = {
  thumbIndex: number; // thumb tip ↔ index tip, relative to hand size
  indexExt: number;   // >1 extended, <1 curled
  middleExt: number;
  ringExt: number;
  pinkyExt: number;
};

// Tuned on 3D world landmarks (Naama, Dec 29)
export const GRIP_THRESHOLDS = {
  extended: 1.15,       // all fingers above this = open hand
  fistMax: 0.82,        // all fingers below this = fist
  curled: 1.0,          // middle/ring/pinky below this in a pen grip
  indexMinPen: 0.85,    // index not curled in a pen grip (fist ≈ 0.73, pen ≈ 0.95)
  fingerOnEnter: 0.38,  // thumb↔index below this → finger on pen (on ≈ 0.29)
  fingerOnExit: 0.46,   // thumb↔index above this → finger lifted (lifted ≈ 0.54)
  indexLiftEnter: 1.10, // index must be below this to start drawing (on ≈ 0.95)
  indexLiftExit: 1.20,  // index above this = lifted (lifted ≈ 1.36)
  middleMaxPen: 1.15,   // middle supports the pen, can be half-straight (seen 0.77–1.03)
};

const WRIST = 0, THUMB_TIP = 4,
  INDEX_PIP = 6, INDEX_TIP = 8,
  MIDDLE_MCP = 9, MIDDLE_PIP = 10, MIDDLE_TIP = 12,
  RING_PIP = 14, RING_TIP = 16,
  PINKY_PIP = 18, PINKY_TIP = 20;

type Point3 = { x: number; y: number; z: number };

export function computeGripFeatures(lm: Point3[]): GripFeatures {
  const d = (a: number, b: number) =>
    Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y, lm[a].z - lm[b].z);
  const handSize = d(WRIST, MIDDLE_MCP);
  const ext = (tip: number, pip: number) => d(tip, WRIST) / d(pip, WRIST);

  return {
    thumbIndex: d(THUMB_TIP, INDEX_TIP) / handSize,
    indexExt: ext(INDEX_TIP, INDEX_PIP),
    middleExt: ext(MIDDLE_TIP, MIDDLE_PIP),
    ringExt: ext(RING_TIP, RING_PIP),
    pinkyExt: ext(PINKY_TIP, PINKY_PIP),
  };
}

export function classifyGrip(f: GripFeatures, t = GRIP_THRESHOLDS): Grip {
  const fingers = [f.indexExt, f.middleExt, f.ringExt, f.pinkyExt];

  if (fingers.every((r) => r > t.extended)) return "open";
  if (fingers.every((r) => r < t.fistMax)) return "fist";
  if (
    f.middleExt < t.middleMaxPen &&
    f.ringExt < t.curled &&
    f.pinkyExt < t.curled &&
    f.indexExt >= t.indexMinPen
  ) {
    return "pen";
  }
  return "other";
}

/** Finger on/off with hysteresis, using two signals: thumb↔index distance and index extension. */
export class FingerOnPen {
  private on = false;

  update(f: GripFeatures, t = GRIP_THRESHOLDS): boolean {
    const down = f.thumbIndex < t.fingerOnEnter && f.indexExt < t.indexLiftEnter;
    const lifted = f.thumbIndex > t.fingerOnExit || f.indexExt > t.indexLiftExit;

    if (this.on && lifted) this.on = false;
    else if (!this.on && down) this.on = true;
    return this.on;
  }

  reset(): void {
    this.on = false;
  }
}
/** Changes the grip only after it is seen for several frames in a row.
 *  Leaving "pen" needs more frames, so a short misread doesn't cut a stroke. */
export class GripStabilizer {
  private current: Grip | null = null;
  private candidate: Grip | null = null;
  private count = 0;
  private readonly enterFrames = 4;    // ~70 ms at 60 FPS
  private readonly leavePenFrames = 10; // ~170 ms at 60 FPS

  update(raw: Grip): Grip {
    if (this.current === null) {
      this.current = raw;
      return raw;
    }
    if (raw === this.current) {
      this.candidate = null;
      this.count = 0;
      return this.current;
    }

    if (raw === this.candidate) this.count++;
    else {
      this.candidate = raw;
      this.count = 1;
    }

    const needed = this.current === "pen" ? this.leavePenFrames : this.enterFrames;
    if (this.count >= needed) {
      this.current = raw;
      this.candidate = null;
      this.count = 0;
    }
    return this.current;
  }

  reset(): void {
    this.current = null;
    this.candidate = null;
    this.count = 0;
  }
}