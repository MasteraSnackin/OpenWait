"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

export type ChairStandMetrics = {
  validRepetitions: number;
  durationSeconds: number;
  medianStandTimeSeconds: number;
  paceChangePercent: number;
  partialRepetitions: number;
  usedHands: boolean;
  captureConfidence: number;
  source: "camera" | "demo";
};

export type FunctionalCameraCheckProps = {
  baselineRepetitions?: number;
  onComplete(metrics: ChairStandMetrics): void;
  onCancel?(): void;
  onSafetyStop?(reason: string): void;
};

type Landmark = {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
};

type PoseResult = {
  landmarks?: Landmark[][];
};

type PoseLandmarkerHandle = {
  detectForVideo(video: HTMLVideoElement, timestamp: number): PoseResult;
  close(): void;
};

type SafetyKey =
  | "dizziness"
  | "chestPain"
  | "breathlessness"
  | "unsteadiness";

type SafetyAnswers = Record<SafetyKey, boolean | null>;

type View =
  | "safety"
  | "aborted"
  | "camera"
  | "ready"
  | "countdown"
  | "active"
  | "results";

type CaptureMode = "camera" | "demo";
type CameraStatus = "idle" | "requesting" | "loading" | "ready" | "error";
type PoseClass = "seated" | "standing" | "transition";
type RepPhase =
  | "seeking-seated"
  | "seated"
  | "rising"
  | "standing"
  | "lowering";

type Quality = {
  valid: boolean;
  score: number;
  message: string;
};

type PoseSample = {
  classification: PoseClass;
  handSupport: boolean;
};

type RepMachine = {
  phase: RepPhase;
  candidate: PoseClass | null;
  candidateSince: number;
  phaseSince: number;
  movementStartedAt: number | null;
  validRepetitions: number;
  partialRepetitions: number;
  standTimes: number[];
  usedHands: boolean;
};

type CaptureStats = {
  totalFrames: number;
  validFrames: number;
  qualityTotal: number;
};

const ASSESSMENT_SECONDS = 30;
const COUNTDOWN_SECONDS = 3;
const DEMO_SPEED = 4;
const STABLE_POSE_MS = 180;
const DEMO_TRANSITION_PROGRESS = 0.45;
const DEMO_PARTIAL_PEAK_PROGRESS = 0.5;
const DEMO_TRANSITION_HOLD_SECONDS = 0.45;
const WASM_BASE_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm";
const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

const SAFETY_QUESTIONS: Array<{
  key: SafetyKey;
  label: string;
  detail: string;
}> = [
  {
    key: "dizziness",
    label: "Dizziness or feeling faint",
    detail: "Including dizziness when standing up",
  },
  {
    key: "chestPain",
    label: "Chest pain or pressure",
    detail: "New, unexplained or currently present",
  },
  {
    key: "breathlessness",
    label: "New breathlessness",
    detail: "More short of breath than is normal for you",
  },
  {
    key: "unsteadiness",
    label: "Unsteadiness on your feet",
    detail: "Feeling that you may stumble or fall",
  },
];

const SKELETON_CONNECTIONS: Array<[number, number]> = [
  [0, 11],
  [0, 12],
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [27, 31],
  [28, 32],
];

const INITIAL_SAFETY_ANSWERS: SafetyAnswers = {
  dizziness: null,
  chestPain: null,
  breathlessness: null,
  unsteadiness: null,
};

const INITIAL_QUALITY: Quality = {
  valid: false,
  score: 0,
  message: "Camera not checked yet",
};

function clamp(value: number, minimum = 0, maximum = 1) {
  return Math.min(maximum, Math.max(minimum, value));
}

function distance(a: Landmark, b: Landmark) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function angleAt(a: Landmark, vertex: Landmark, c: Landmark) {
  const firstX = a.x - vertex.x;
  const firstY = a.y - vertex.y;
  const secondX = c.x - vertex.x;
  const secondY = c.y - vertex.y;
  const denominator =
    Math.hypot(firstX, firstY) * Math.hypot(secondX, secondY);

  if (denominator < 0.0001) return 0;

  const cosine = clamp(
    (firstX * secondX + firstY * secondY) / denominator,
    -1,
    1,
  );
  return (Math.acos(cosine) * 180) / Math.PI;
}

function visibility(landmark: Landmark | undefined) {
  return landmark?.visibility ?? 1;
}

function sideIndices(landmarks: Landmark[]) {
  const sides = [
    { shoulder: 11, hip: 23, knee: 25, ankle: 27, wrist: 15 },
    { shoulder: 12, hip: 24, knee: 26, ankle: 28, wrist: 16 },
  ];

  return sides.sort((first, second) => {
    const score = (side: (typeof sides)[number]) =>
      [side.shoulder, side.hip, side.knee, side.ankle]
        .map((index) => visibility(landmarks[index]))
        .reduce((total, value) => total + value, 0);
    return score(second) - score(first);
  })[0];
}

function assessQuality(poses: Landmark[][]): Quality {
  if (poses.length === 0) {
    return { valid: false, score: 0, message: "Step into the camera frame" };
  }

  if (poses.length > 1) {
    return {
      valid: false,
      score: 0,
      message: "Only one person can be in frame",
    };
  }

  const landmarks = poses[0];
  if (!landmarks || landmarks.length < 29) {
    return { valid: false, score: 0, message: "Full body not detected" };
  }

  const side = sideIndices(landmarks);
  const points = [
    landmarks[side.shoulder],
    landmarks[side.hip],
    landmarks[side.knee],
    landmarks[side.ankle],
  ];
  const meanVisibility =
    points.reduce((total, point) => total + visibility(point), 0) /
    points.length;
  const allInFrame = points.every(
    (point) =>
      point && point.x > 0.035 && point.x < 0.965 && point.y > 0.025 && point.y < 0.98,
  );
  const bodyHeight = Math.abs(
    landmarks[side.ankle].y - landmarks[side.shoulder].y,
  );
  const usefulScale = bodyHeight >= 0.34 && bodyHeight <= 0.94;
  const score = clamp(
    meanVisibility * 0.62 + (allInFrame ? 0.2 : 0) + (usefulScale ? 0.18 : 0.04),
  );

  if (!allInFrame) {
    return {
      valid: false,
      score,
      message: "Move back until your shoulders and feet are visible",
    };
  }
  if (bodyHeight < 0.34) {
    return {
      valid: false,
      score,
      message: "Move a little closer to the camera",
    };
  }
  if (bodyHeight > 0.94) {
    return {
      valid: false,
      score,
      message: "Move back so your full body stays visible",
    };
  }
  if (meanVisibility < 0.58) {
    return {
      valid: false,
      score,
      message: "Improve the light and keep your body unobstructed",
    };
  }

  return {
    valid: true,
    score,
    message: score > 0.86 ? "Framing looks good" : "Pose visible — hold this position",
  };
}

function classifyPose(landmarks: Landmark[]): PoseSample | null {
  if (landmarks.length < 29) return null;

  const side = sideIndices(landmarks);
  const shoulder = landmarks[side.shoulder];
  const hip = landmarks[side.hip];
  const knee = landmarks[side.knee];
  const ankle = landmarks[side.ankle];
  const wrist = landmarks[side.wrist];

  if ([shoulder, hip, knee, ankle].some((point) => !point)) return null;
  if (
    [shoulder, hip, knee, ankle].some((point) => visibility(point) < 0.48)
  ) {
    return null;
  }

  const kneeAngle = angleAt(hip, knee, ankle);
  const hipAngle = angleAt(shoulder, hip, knee);
  const torsoLength = Math.max(distance(shoulder, hip), 0.04);
  const hipAboveKnee = knee.y - hip.y;
  const standing =
    kneeAngle >= 154 &&
    hipAngle >= 145 &&
    hipAboveKnee >= Math.max(0.055, torsoLength * 0.34);
  const seated =
    kneeAngle <= 130 &&
    hipAngle <= 137 &&
    hipAboveKnee <= torsoLength * 0.88;
  const wristNearKnee =
    wrist &&
    visibility(wrist) >= 0.45 &&
    distance(wrist, knee) <= torsoLength * 0.62;
  const wristBracedOnThigh =
    wrist &&
    visibility(wrist) >= 0.45 &&
    wrist.y >= hip.y - torsoLength * 0.05 &&
    wrist.y <= knee.y + torsoLength * 0.12 &&
    wrist.x >= Math.min(hip.x, knee.x) - torsoLength * 0.25 &&
    wrist.x <= Math.max(hip.x, knee.x) + torsoLength * 0.25;

  return {
    classification: standing ? "standing" : seated ? "seated" : "transition",
    handSupport: Boolean(wristNearKnee || wristBracedOnThigh),
  };
}

function createRepMachine(): RepMachine {
  return {
    phase: "seeking-seated",
    candidate: null,
    candidateSince: 0,
    phaseSince: 0,
    movementStartedAt: null,
    validRepetitions: 0,
    partialRepetitions: 0,
    standTimes: [],
    usedHands: false,
  };
}

function updateRepMachine(
  machine: RepMachine,
  sample: PoseSample,
  timestamp: number,
) {
  if (sample.classification !== machine.candidate) {
    machine.candidate = sample.classification;
    machine.candidateSince = timestamp;
    return;
  }

  if (timestamp - machine.candidateSince < STABLE_POSE_MS) return;

  const stablePose = sample.classification;
  if ((machine.phase === "rising" || stablePose === "transition") && sample.handSupport) {
    machine.usedHands = true;
  }

  switch (machine.phase) {
    case "seeking-seated":
      if (stablePose === "seated") {
        machine.phase = "seated";
        machine.phaseSince = timestamp;
      }
      break;
    case "seated":
      if (stablePose === "transition") {
        machine.phase = "rising";
        machine.phaseSince = timestamp;
        machine.movementStartedAt = timestamp;
      }
      break;
    case "rising":
      if (stablePose === "standing") {
        machine.validRepetitions += 1;
        machine.phase = "standing";
        machine.phaseSince = timestamp;
        if (machine.movementStartedAt !== null) {
          const standTime = (timestamp - machine.movementStartedAt) / 1000;
          if (standTime >= 0.2 && standTime <= 8) {
            machine.standTimes.push(standTime);
          }
        }
        machine.movementStartedAt = null;
      } else if (
        stablePose === "seated" &&
        timestamp - machine.phaseSince >= 360
      ) {
        machine.partialRepetitions += 1;
        machine.phase = "seated";
        machine.phaseSince = timestamp;
        machine.movementStartedAt = null;
      }
      break;
    case "standing":
      if (stablePose === "transition") {
        machine.phase = "lowering";
        machine.phaseSince = timestamp;
      } else if (stablePose === "seated") {
        machine.phase = "seated";
        machine.phaseSince = timestamp;
      }
      break;
    case "lowering":
      if (stablePose === "seated") {
        machine.phase = "seated";
        machine.phaseSince = timestamp;
      } else if (stablePose === "standing") {
        machine.phase = "standing";
        machine.phaseSince = timestamp;
      }
      break;
  }
}

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function round(value: number, places = 1) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function ease(value: number) {
  const clamped = clamp(value);
  return clamped * clamped * (3 - 2 * clamped);
}

function interpolateLandmarks(
  from: Landmark[],
  to: Landmark[],
  progress: number,
) {
  const amount = ease(progress);
  return from.map((point, index) => ({
    x: point.x + (to[index].x - point.x) * amount,
    y: point.y + (to[index].y - point.y) * amount,
    z: 0,
    visibility: 0.96,
  }));
}

function demoPose(elapsedSeconds: number): Landmark[] {
  const seated = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.96,
  }));
  const standing = seated.map((point) => ({ ...point }));

  Object.assign(seated[0], { x: 0.46, y: 0.16 });
  Object.assign(seated[11], { x: 0.43, y: 0.25 });
  Object.assign(seated[12], { x: 0.49, y: 0.25 });
  Object.assign(seated[13], { x: 0.36, y: 0.34 });
  Object.assign(seated[14], { x: 0.56, y: 0.34 });
  Object.assign(seated[15], { x: 0.29, y: 0.45 });
  Object.assign(seated[16], { x: 0.66, y: 0.45 });
  Object.assign(seated[23], { x: 0.47, y: 0.53 });
  Object.assign(seated[24], { x: 0.53, y: 0.53 });
  Object.assign(seated[25], { x: 0.63, y: 0.57 });
  Object.assign(seated[26], { x: 0.69, y: 0.57 });
  Object.assign(seated[27], { x: 0.62, y: 0.9 });
  Object.assign(seated[28], { x: 0.68, y: 0.9 });
  Object.assign(seated[31], { x: 0.58, y: 0.92 });
  Object.assign(seated[32], { x: 0.72, y: 0.92 });

  Object.assign(standing[0], { x: 0.5, y: 0.08 });
  Object.assign(standing[11], { x: 0.47, y: 0.18 });
  Object.assign(standing[12], { x: 0.53, y: 0.18 });
  Object.assign(standing[13], { x: 0.41, y: 0.31 });
  Object.assign(standing[14], { x: 0.59, y: 0.31 });
  Object.assign(standing[15], { x: 0.36, y: 0.48 });
  Object.assign(standing[16], { x: 0.64, y: 0.48 });
  Object.assign(standing[23], { x: 0.48, y: 0.42 });
  Object.assign(standing[24], { x: 0.52, y: 0.42 });
  Object.assign(standing[25], { x: 0.48, y: 0.66 });
  Object.assign(standing[26], { x: 0.52, y: 0.66 });
  Object.assign(standing[27], { x: 0.47, y: 0.9 });
  Object.assign(standing[28], { x: 0.53, y: 0.9 });
  Object.assign(standing[31], { x: 0.43, y: 0.92 });
  Object.assign(standing[32], { x: 0.57, y: 0.92 });

  if (elapsedSeconds < 0.45) return seated;

  const cycleLength = 2.9;
  const cycleIndex = Math.floor((elapsedSeconds - 0.45) / cycleLength);
  if (cycleIndex >= 10) return seated;

  const cycleTime = (elapsedSeconds - 0.45) % cycleLength;
  const restAtStart = 0.28;
  const riseDuration = cycleIndex < 5 ? 0.58 + cycleIndex * 0.025 : 0.74 + (cycleIndex - 5) * 0.035;
  const partialCycle = cycleIndex === 6;
  const standDuration = 0.38;
  const lowerDuration = 0.62;

  if (cycleTime < restAtStart) return seated;
  let movementTime = cycleTime - restAtStart;

  if (partialCycle) {
    const partialRise = 0.66;
    if (movementTime < partialRise) {
      const progress =
        (movementTime / partialRise) * DEMO_PARTIAL_PEAK_PROGRESS;
      return interpolateLandmarks(seated, standing, progress);
    }
    movementTime -= partialRise;
    if (movementTime < DEMO_TRANSITION_HOLD_SECONDS) {
      return interpolateLandmarks(
        seated,
        standing,
        DEMO_PARTIAL_PEAK_PROGRESS,
      );
    }
    movementTime -= DEMO_TRANSITION_HOLD_SECONDS;
    if (movementTime < partialRise) {
      const progress =
        (1 - movementTime / partialRise) * DEMO_PARTIAL_PEAK_PROGRESS;
      return interpolateLandmarks(seated, standing, progress);
    }
    return seated;
  }

  const firstRiseDuration = riseDuration * DEMO_TRANSITION_PROGRESS;
  const secondRiseDuration = riseDuration - firstRiseDuration;
  if (movementTime < firstRiseDuration) {
    return interpolateLandmarks(
      seated,
      standing,
      (movementTime / firstRiseDuration) * DEMO_TRANSITION_PROGRESS,
    );
  }
  movementTime -= firstRiseDuration;
  if (movementTime < DEMO_TRANSITION_HOLD_SECONDS) {
    return interpolateLandmarks(
      seated,
      standing,
      DEMO_TRANSITION_PROGRESS,
    );
  }
  movementTime -= DEMO_TRANSITION_HOLD_SECONDS;
  if (movementTime < secondRiseDuration) {
    const progress =
      DEMO_TRANSITION_PROGRESS +
      (movementTime / secondRiseDuration) *
        (1 - DEMO_TRANSITION_PROGRESS);
    return interpolateLandmarks(seated, standing, progress);
  }
  movementTime -= secondRiseDuration;
  if (movementTime < standDuration) {
    return standing;
  }
  movementTime -= standDuration;
  if (movementTime < lowerDuration) {
    return interpolateLandmarks(
      standing,
      seated,
      movementTime / lowerDuration,
    );
  }
  return seated;
}

function drawPose(
  canvas: HTMLCanvasElement,
  landmarks: Landmark[] | undefined,
  video: HTMLVideoElement | null,
  valid: boolean,
) {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.round(bounds.width * pixelRatio));
  const height = Math.max(1, Math.round(bounds.height * pixelRatio));

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const context = canvas.getContext("2d");
  if (!context) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, bounds.width, bounds.height);
  if (!landmarks) return;

  const sourceWidth = video?.videoWidth || 16;
  const sourceHeight = video?.videoHeight || 9;
  const scale = Math.min(bounds.width / sourceWidth, bounds.height / sourceHeight);
  const drawnWidth = sourceWidth * scale;
  const drawnHeight = sourceHeight * scale;
  const offsetX = (bounds.width - drawnWidth) / 2;
  const offsetY = (bounds.height - drawnHeight) / 2;
  const point = (landmark: Landmark) => ({
    x: offsetX + landmark.x * drawnWidth,
    y: offsetY + landmark.y * drawnHeight,
  });

  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = 3;
  context.strokeStyle = valid ? "rgba(45, 212, 191, 0.92)" : "rgba(251, 191, 36, 0.9)";
  context.shadowColor = valid
    ? "rgba(45, 212, 191, 0.35)"
    : "rgba(251, 191, 36, 0.3)";
  context.shadowBlur = 8;

  for (const [fromIndex, toIndex] of SKELETON_CONNECTIONS) {
    const from = landmarks[fromIndex];
    const to = landmarks[toIndex];
    if (!from || !to || visibility(from) < 0.35 || visibility(to) < 0.35) {
      continue;
    }
    const start = point(from);
    const end = point(to);
    context.beginPath();
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
  }

  context.shadowBlur = 0;
  for (const index of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const landmark = landmarks[index];
    if (!landmark || visibility(landmark) < 0.35) continue;
    const location = point(landmark);
    context.beginPath();
    context.arc(location.x, location.y, 4.5, 0, Math.PI * 2);
    context.fillStyle = valid ? "#ccfbf1" : "#fef3c7";
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = valid ? "#0f766e" : "#b45309";
    context.stroke();
  }
}

function humaniseCameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Camera access was blocked. Allow camera permission in your browser, then try again.";
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "No camera was found on this device.";
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return "The camera is already in use by another application.";
    }
  }
  return "The camera or pose model could not start. You can retry or use the synthetic demo.";
}

function StatusIcon({ good }: { good: boolean }) {
  return good ? (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none">
      <path d="m5 10 3 3 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none">
      <path d="M10 6v4m0 4h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export default function FunctionalCameraCheck({
  baselineRepetitions,
  onComplete,
  onCancel,
  onSafetyStop,
}: FunctionalCameraCheckProps) {
  const id = useId().replaceAll(":", "");
  const [view, setView] = useState<View>("safety");
  const [answers, setAnswers] = useState<SafetyAnswers>(INITIAL_SAFETY_ANSWERS);
  const [captureMode, setCaptureMode] = useState<CaptureMode>("camera");
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [quality, setQuality] = useState<Quality>(INITIAL_QUALITY);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(ASSESSMENT_SECONDS);
  const [liveRepetitions, setLiveRepetitions] = useState(0);
  const [livePartialRepetitions, setLivePartialRepetitions] = useState(0);
  const [livePhase, setLivePhase] = useState<RepPhase>("seeking-seated");
  const [isPaused, setIsPaused] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [safetyStopReason, setSafetyStopReason] = useState<string | null>(null);
  const [result, setResult] = useState<ChairStandMetrics | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarkerHandle | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const cameraAttemptRef = useRef(0);
  const mountedRef = useRef(false);
  const viewRef = useRef<View>(view);
  const activeStartedAtRef = useRef(0);
  const pausedAtRef = useRef<number | null>(null);
  const totalPausedMsRef = useRef(0);
  const lastDetectionTimestampRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const consecutiveDetectionErrorsRef = useRef(0);
  const lastQualityUiUpdateRef = useRef(0);
  const lastMetricsUiUpdateRef = useRef(0);
  const lastProcessedFrameActiveMsRef = useRef(0);
  const lastUsableFrameActiveMsRef = useRef(0);
  const invalidPoseSinceActiveMsRef = useRef<number | null>(null);
  const completionSentRef = useRef(false);
  const machineRef = useRef<RepMachine>(createRepMachine());
  const statsRef = useRef<CaptureStats>({
    totalFrames: 0,
    validFrames: 0,
    qualityTotal: 0,
  });

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const releaseResources = useCallback(() => {
    cameraAttemptRef.current += 1;

    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }

    const landmarker = landmarkerRef.current;
    const stream = streamRef.current;
    landmarkerRef.current = null;
    streamRef.current = null;

    try {
      landmarker?.close();
    } catch {
      // A failed model close must never leave the camera running.
    } finally {
      stream?.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Continue stopping any remaining tracks.
        }
      });
      if (videoRef.current) videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      releaseResources();
    };
  }, [releaseResources]);

  const elapsedActiveMs = useCallback((timestamp: number) => {
    const currentPause =
      pausedAtRef.current === null ? 0 : timestamp - pausedAtRef.current;
    return Math.max(
      0,
      timestamp -
        activeStartedAtRef.current -
        totalPausedMsRef.current -
        currentPause,
    );
  }, []);

  const resetCounters = useCallback(() => {
    machineRef.current = createRepMachine();
    statsRef.current = { totalFrames: 0, validFrames: 0, qualityTotal: 0 };
    completionSentRef.current = false;
    lastQualityUiUpdateRef.current = 0;
    lastMetricsUiUpdateRef.current = 0;
    lastProcessedFrameActiveMsRef.current = 0;
    lastUsableFrameActiveMsRef.current = 0;
    invalidPoseSinceActiveMsRef.current = null;
    setLiveRepetitions(0);
    setLivePartialRepetitions(0);
    setLivePhase("seeking-seated");
    setRemainingSeconds(ASSESSMENT_SECONDS);
  }, []);

  const completeAssessment = useCallback(
    (source: CaptureMode) => {
      if (completionSentRef.current) return;
      completionSentRef.current = true;

      const machine = machineRef.current;
      if (machine.phase === "rising" && machine.movementStartedAt !== null) {
        machine.partialRepetitions += 1;
      }

      const firstHalf = machine.standTimes.slice(
        0,
        Math.floor(machine.standTimes.length / 2),
      );
      const secondHalf = machine.standTimes.slice(
        Math.floor(machine.standTimes.length / 2),
      );
      const earlyPace = median(firstHalf);
      const latePace = median(secondHalf);
      const paceChange =
        machine.standTimes.length >= 4 && earlyPace > 0
          ? ((latePace - earlyPace) / earlyPace) * 100
          : 0;
      const stats = statsRef.current;
      const validFrameRatio = stats.totalFrames
        ? stats.validFrames / stats.totalFrames
        : 0;
      const meanQuality = stats.validFrames
        ? stats.qualityTotal / stats.validFrames
        : 0;
      const frameCoverage = clamp(
        stats.totalFrames / (ASSESSMENT_SECONDS * 5),
      );
      const confidence = clamp(
        (validFrameRatio * 0.58 + meanQuality * 0.42) * frameCoverage,
      );

      const metrics: ChairStandMetrics = {
        validRepetitions: machine.validRepetitions,
        durationSeconds: ASSESSMENT_SECONDS,
        medianStandTimeSeconds: round(median(machine.standTimes), 2),
        paceChangePercent: round(paceChange, 1),
        partialRepetitions: machine.partialRepetitions,
        usedHands: machine.usedHands,
        captureConfidence: source === "demo" ? 0 : round(confidence, 2),
        source,
      };

      const recentUsableFrame =
        ASSESSMENT_SECONDS * 1000 - lastUsableFrameActiveMsRef.current <= 2000;
      const usableCapture =
        frameCoverage >= 0.75 &&
        validFrameRatio >= 0.6 &&
        confidence >= 0.65 &&
        recentUsableFrame;

      if (source === "camera" && !usableCapture) {
        setCameraStatus("error");
        setCameraError(
          "There was not enough clear, continuous pose data to produce a result. No metrics were saved; adjust the framing and retry.",
        );
        setNotice(
          "Low-confidence captures are rejected rather than treated as health measurements.",
        );
        setView("camera");
        releaseResources();
        return;
      }

      setResult(metrics);
      setRemainingSeconds(0);
      setView("results");
      releaseResources();
      onComplete(metrics);
    },
    [onComplete, releaseResources],
  );

  useEffect(() => {
    const handleVisibility = () => {
      const now = performance.now();

      if (document.hidden) {
        if (viewRef.current === "countdown") {
          if (countdownTimerRef.current !== null) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          setCountdown(null);
          setNotice("Countdown stopped because this tab was hidden. Start again when you are ready.");
          setView("ready");
        } else if (viewRef.current === "active" && pausedAtRef.current === null) {
          pausedAtRef.current = now;
          setIsPaused(true);
        }
      } else if (pausedAtRef.current !== null) {
        totalPausedMsRef.current += now - pausedAtRef.current;
        pausedAtRef.current = null;
        setIsPaused(false);
        resetCounters();
        setNotice(
          "The incomplete check was discarded when this tab was hidden. Check your framing, then start again.",
        );
        setView("ready");
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [resetCounters]);

  const startCamera = useCallback(async () => {
    releaseResources();
    setCaptureMode("camera");
    setCameraStatus("requesting");
    setCameraError(null);
    setNotice(null);
    setQuality({ valid: false, score: 0, message: "Waiting for camera permission" });

    const attempt = cameraAttemptRef.current;
    let stream: MediaStream | null = null;
    let landmarker: PoseLandmarkerHandle | null = null;

    const stale = () =>
      !mountedRef.current || attempt !== cameraAttemptRef.current;
    const disposeLateResources = () => {
      try {
        landmarker?.close();
      } catch {
        // Stale cleanup must continue even if the model cannot close cleanly.
      } finally {
        stream?.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Continue stopping any remaining tracks.
          }
        });
      }
    };

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access is not available in this browser");
      }

      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
        },
      });

      if (stale()) {
        disposeLateResources();
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Camera preview is unavailable");
      video.srcObject = stream;
      await video.play();

      if (stale()) {
        disposeLateResources();
        return;
      }

      setCameraStatus("loading");
      setQuality({ valid: false, score: 0, message: "Loading on-device pose tracking" });

      const visionTasks = await import("@mediapipe/tasks-vision");
      const visionFiles = await visionTasks.FilesetResolver.forVisionTasks(
        WASM_BASE_URL,
      );
      const options = {
        baseOptions: {
          modelAssetPath: POSE_MODEL_URL,
          delegate: "GPU" as const,
        },
        runningMode: "VIDEO" as const,
        numPoses: 2,
        minPoseDetectionConfidence: 0.55,
        minPosePresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      };

      try {
        landmarker = (await visionTasks.PoseLandmarker.createFromOptions(
          visionFiles,
          options,
        )) as PoseLandmarkerHandle;
      } catch {
        landmarker = (await visionTasks.PoseLandmarker.createFromOptions(
          visionFiles,
          {
            ...options,
            baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "CPU" },
          },
        )) as PoseLandmarkerHandle;
      }

      if (stale()) {
        disposeLateResources();
        return;
      }

      landmarkerRef.current = landmarker;
      lastVideoTimeRef.current = -1;
      lastDetectionTimestampRef.current = 0;
      consecutiveDetectionErrorsRef.current = 0;
      setCameraStatus("ready");
      setView("ready");
    } catch (error) {
      if (stale()) {
        disposeLateResources();
        return;
      }
      releaseResources();
      setCameraStatus("error");
      setCameraError(humaniseCameraError(error));
      setQuality({ valid: false, score: 0, message: "Camera setup incomplete" });
    }
  }, [releaseResources]);

  const activateDemo = useCallback(() => {
    releaseResources();
    setCaptureMode("demo");
    setCameraStatus("idle");
    setCameraError(null);
    setNotice("Synthetic demo mode is active. No camera data or health measurement is being captured.");
    setQuality({ valid: true, score: 0.94, message: "Synthetic pose ready" });
    setView("ready");
  }, [releaseResources]);

  const beginCountdown = useCallback(() => {
    if (captureMode === "camera" && (!quality.valid || cameraStatus !== "ready")) {
      setNotice("Adjust your position until the framing check is green.");
      return;
    }

    resetCounters();
    setNotice(null);
    setCountdown(COUNTDOWN_SECONDS);
    setView("countdown");

    let value = COUNTDOWN_SECONDS;
    countdownTimerRef.current = window.setInterval(() => {
      if (document.hidden) return;
      value -= 1;
      if (value <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        activeStartedAtRef.current = performance.now();
        totalPausedMsRef.current = 0;
        pausedAtRef.current = null;
        setIsPaused(false);
        setCountdown(null);
        setView("active");
      } else {
        setCountdown(value);
      }
    }, 1000);
  }, [cameraStatus, captureMode, quality.valid, resetCounters]);

  useEffect(() => {
    if (
      captureMode !== "camera" ||
      cameraStatus !== "ready" ||
      !["ready", "countdown", "active"].includes(view)
    ) {
      return;
    }

    let cancelled = false;

    const frame = (timestamp: number) => {
      if (cancelled) return;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;

      if (
        video &&
        canvas &&
        landmarker &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        !document.hidden &&
        pausedAtRef.current === null &&
        video.currentTime !== lastVideoTimeRef.current
      ) {
        lastVideoTimeRef.current = video.currentTime;
        const detectionTimestamp = Math.max(
          timestamp,
          lastDetectionTimestampRef.current + 0.01,
        );
        lastDetectionTimestampRef.current = detectionTimestamp;

        try {
          const poses = landmarker.detectForVideo(video, detectionTimestamp).landmarks ?? [];
          consecutiveDetectionErrorsRef.current = 0;
          const frameQuality = assessQuality(poses);
          const landmarks = poses.length === 1 ? poses[0] : undefined;
          drawPose(canvas, landmarks, video, frameQuality.valid);

          if (timestamp - lastQualityUiUpdateRef.current > 140) {
            setQuality(frameQuality);
            lastQualityUiUpdateRef.current = timestamp;
          }

          if (view === "countdown" && !frameQuality.valid) {
            if (countdownTimerRef.current !== null) {
              window.clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            setCountdown(null);
            setNotice(
              "Framing changed during the countdown. Reposition until the framing check is green, then start again.",
            );
            setView("ready");
            return;
          }

          if (view === "active") {
            const activeMs = elapsedActiveMs(timestamp);
            lastProcessedFrameActiveMsRef.current = activeMs;
            statsRef.current.totalFrames += 1;

            let usablePose = false;
            if (frameQuality.valid && landmarks) {
              const sample = classifyPose(landmarks);
              if (sample) {
                usablePose = true;
                statsRef.current.validFrames += 1;
                statsRef.current.qualityTotal += frameQuality.score;
                updateRepMachine(machineRef.current, sample, activeMs);
              }
            }

            if (usablePose) {
              lastUsableFrameActiveMsRef.current = activeMs;
              invalidPoseSinceActiveMsRef.current = null;
            } else if (invalidPoseSinceActiveMsRef.current === null) {
              invalidPoseSinceActiveMsRef.current = activeMs;
            } else if (
              activeMs - invalidPoseSinceActiveMsRef.current >= 3000
            ) {
              setCameraStatus("error");
              setCameraError(
                "Pose tracking was lost for more than three seconds. The incomplete check was discarded; adjust the framing and retry.",
              );
              setNotice("No movement metrics were produced from the incomplete capture.");
              setView("camera");
              releaseResources();
              return;
            }

            if (timestamp - lastMetricsUiUpdateRef.current > 90) {
              setLiveRepetitions(machineRef.current.validRepetitions);
              setLivePartialRepetitions(machineRef.current.partialRepetitions);
              setLivePhase(machineRef.current.phase);
              setRemainingSeconds(
                Math.max(0, ASSESSMENT_SECONDS - activeMs / 1000),
              );
              lastMetricsUiUpdateRef.current = timestamp;
            }

            if (activeMs >= ASSESSMENT_SECONDS * 1000) {
              completeAssessment("camera");
              return;
            }
          }
        } catch {
          consecutiveDetectionErrorsRef.current += 1;
          const detectionQuality = {
            valid: false,
            score: 0,
            message: "Pose tracking paused — hold still for a moment",
          };
          setQuality(detectionQuality);
          if (view === "active") statsRef.current.totalFrames += 1;
          if (consecutiveDetectionErrorsRef.current >= 20) {
            setCameraStatus("error");
            setCameraError(
              "On-device pose tracking stopped unexpectedly. No result was saved; retry or use the synthetic demo.",
            );
            setNotice(
              view === "active"
                ? "The movement check ended without producing metrics."
                : null,
            );
            setView("camera");
            releaseResources();
            return;
          }
        }
      } else if (view === "active" && !document.hidden && pausedAtRef.current === null) {
        const activeMs = elapsedActiveMs(timestamp);
        if (activeMs - lastProcessedFrameActiveMsRef.current >= 3000) {
          setCameraStatus("error");
          setCameraError(
            "The camera stopped providing fresh frames. The incomplete check was discarded; reconnect the camera and retry.",
          );
          setNotice("No movement metrics were produced from the incomplete capture.");
          setView("camera");
          releaseResources();
          return;
        }
        setRemainingSeconds(
          Math.max(0, ASSESSMENT_SECONDS - activeMs / 1000),
        );
        if (activeMs >= ASSESSMENT_SECONDS * 1000) {
          completeAssessment("camera");
          return;
        }
      }

      animationFrameRef.current = requestAnimationFrame(frame);
    };

    animationFrameRef.current = requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [
    cameraStatus,
    captureMode,
    completeAssessment,
    elapsedActiveMs,
    releaseResources,
    view,
  ]);

  useEffect(() => {
    if (captureMode !== "demo" || !["ready", "countdown", "active"].includes(view)) {
      return;
    }

    let cancelled = false;

    const frame = (timestamp: number) => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const activeMs = view === "active" ? elapsedActiveMs(timestamp) * DEMO_SPEED : 0;
      const landmarks = demoPose(activeMs / 1000);
      const frameQuality = assessQuality([landmarks]);
      drawPose(canvas, landmarks, null, frameQuality.valid);

      if (view === "active" && !document.hidden && pausedAtRef.current === null) {
        const sample = classifyPose(landmarks);
        statsRef.current.totalFrames += 1;
        if (sample) {
          statsRef.current.validFrames += 1;
          statsRef.current.qualityTotal += frameQuality.score;
          updateRepMachine(machineRef.current, sample, activeMs);
        }

        if (timestamp - lastMetricsUiUpdateRef.current > 80) {
          setLiveRepetitions(machineRef.current.validRepetitions);
          setLivePartialRepetitions(machineRef.current.partialRepetitions);
          setLivePhase(machineRef.current.phase);
          setRemainingSeconds(
            Math.max(0, ASSESSMENT_SECONDS - activeMs / 1000),
          );
          lastMetricsUiUpdateRef.current = timestamp;
        }

        if (activeMs >= ASSESSMENT_SECONDS * 1000) {
          completeAssessment("demo");
          return;
        }
      }

      animationFrameRef.current = requestAnimationFrame(frame);
    };

    animationFrameRef.current = requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [captureMode, completeAssessment, elapsedActiveMs, view]);

  const cancelAssessment = useCallback(() => {
    releaseResources();
    setView("safety");
    setAnswers(INITIAL_SAFETY_ANSWERS);
    setCameraStatus("idle");
    setCameraError(null);
    setCaptureMode("camera");
    setQuality(INITIAL_QUALITY);
    setCountdown(null);
    setIsPaused(false);
    setNotice(null);
    setSafetyStopReason(null);
    setResult(null);
    resetCounters();
    onCancel?.();
  }, [onCancel, releaseResources, resetCounters]);

  const stopForSafety = useCallback(
    (reason: string) => {
      releaseResources();
      completionSentRef.current = true;
      setCountdown(null);
      setIsPaused(false);
      setSafetyStopReason(reason);
      setNotice(null);
      setView("aborted");
      onSafetyStop?.(reason);
    },
    [onSafetyStop, releaseResources],
  );

  const allSafetyAnswered = useMemo(
    () => Object.values(answers).every((answer) => answer !== null),
    [answers],
  );
  const hasRedFlag = useMemo(
    () => Object.values(answers).some((answer) => answer === true),
    [answers],
  );

  const progressStep =
    view === "safety" || view === "aborted"
      ? 1
      : view === "camera" || view === "ready"
        ? 2
        : 3;

  const phaseInstruction: Record<RepPhase, string> = {
    "seeking-seated": "Sit fully on the chair to begin",
    seated: "Stand up when you are ready",
    rising: "Keep going — stand tall",
    standing: "Good. Sit down with control",
    lowering: "Lower slowly until seated",
  };

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="mx-auto w-full max-w-5xl overflow-hidden rounded-[28px] border border-slate-200 bg-white text-slate-950 shadow-[0_24px_80px_rgba(15,23,42,0.12)]"
    >
      <header className="border-b border-slate-200 bg-slate-950 px-5 py-5 text-white sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-400 text-slate-950">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none">
                <path d="M4 12h4l2-5 4 10 2-5h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-300">
                OpenWait
              </p>
              <h2 id={`${id}-title`} className="text-lg font-semibold sm:text-xl">
                30-second chair-stand check
              </h2>
            </div>
          </div>
          <p className="max-w-md text-sm leading-5 text-slate-300">
            A functional signal for clinician review — not a diagnosis or muscle-mass measurement.
          </p>
        </div>

        <ol aria-label="Assessment progress" className="mt-5 grid grid-cols-3 gap-2 text-xs sm:text-sm">
          {["Safety", "Camera", "Movement"].map((label, index) => {
            const step = index + 1;
            const current = progressStep === step;
            const complete = progressStep > step;
            return (
              <li
                key={label}
                aria-current={current ? "step" : undefined}
                className={`flex items-center gap-2 rounded-xl px-2.5 py-2 ${
                  current
                    ? "bg-white text-slate-950"
                    : complete
                      ? "bg-teal-400/15 text-teal-200"
                      : "bg-white/5 text-slate-400"
                }`}
              >
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                    current
                      ? "bg-teal-400 text-slate-950"
                      : complete
                        ? "bg-teal-400/20 text-teal-200"
                        : "bg-white/10"
                  }`}
                >
                  {complete ? "✓" : step}
                </span>
                {label}
              </li>
            );
          })}
        </ol>
      </header>

      <div className="p-5 sm:p-8">
        {view === "safety" && (
          <div className="mx-auto max-w-3xl">
            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
                Safety first
              </p>
              <h3 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Before the camera starts
              </h3>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
                Answer every question based on how you feel now. A “Yes” stops this check; it is not treated as a normal result.
              </p>
            </div>

            <fieldset className="space-y-3">
              <legend className="sr-only">Current safety symptoms</legend>
              {SAFETY_QUESTIONS.map((question) => (
                <div
                  key={question.key}
                  className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{question.label}</p>
                    <p className="mt-0.5 text-sm text-slate-500">{question.detail}</p>
                  </div>
                  <div className="flex gap-2" role="radiogroup" aria-label={question.label}>
                    {[
                      { label: "No", value: false },
                      { label: "Yes", value: true },
                    ].map((option) => {
                      const selected = answers[question.key] === option.value;
                      const optionId = `${id}-${question.key}-${option.label.toLowerCase()}`;
                      return (
                        <label
                          key={option.label}
                          htmlFor={optionId}
                          className={`min-w-20 cursor-pointer rounded-xl border px-4 py-2 text-center text-sm font-semibold outline-none transition focus-within:ring-2 focus-within:ring-teal-600 focus-within:ring-offset-2 ${
                            selected
                              ? option.value
                                ? "border-rose-500 bg-rose-50 text-rose-800"
                                : "border-teal-600 bg-teal-50 text-teal-800"
                              : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                          }`}
                        >
                          <input
                            id={optionId}
                            type="radio"
                            name={`${id}-${question.key}`}
                            value={String(option.value)}
                            checked={selected}
                            onChange={() =>
                              setAnswers((current) => ({
                                ...current,
                                [question.key]: option.value,
                              }))
                            }
                            className="sr-only"
                          />
                          {option.label}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </fieldset>

            {allSafetyAnswered && hasRedFlag && (
              <div role="alert" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
                <p className="font-semibold">Do not start the movement check.</p>
                <p className="mt-1 leading-5">
                  One or more safety symptoms need clinical attention. The camera remains off.
                </p>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              {onCancel ? (
                <button
                  type="button"
                  onClick={cancelAssessment}
                  className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
                >
                  Cancel
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={!allSafetyAnswered}
                onClick={() => {
                  if (!hasRedFlag) {
                    setSafetyStopReason(null);
                    setView("camera");
                    return;
                  }
                  const symptoms = SAFETY_QUESTIONS.filter(
                    (question) => answers[question.key] === true,
                  )
                    .map((question) => question.label)
                    .join(", ");
                  stopForSafety(`Positive pre-check safety response: ${symptoms}`);
                }}
                className={`rounded-xl px-5 py-3 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                  allSafetyAnswered
                    ? hasRedFlag
                      ? "bg-rose-700 text-white hover:bg-rose-800 focus:ring-rose-600"
                      : "bg-slate-950 text-white hover:bg-slate-800 focus:ring-teal-600"
                    : "cursor-not-allowed bg-slate-200 text-slate-500"
                }`}
              >
                {!allSafetyAnswered
                  ? "Answer all four questions"
                  : hasRedFlag
                    ? "Stop this check"
                    : "Continue to camera setup"}
              </button>
            </div>
          </div>
        )}

        {view === "aborted" && (
          <div className="mx-auto max-w-2xl py-4 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-rose-100 text-rose-700">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8" fill="none">
                <path d="M12 8v5m0 3h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M10.3 4.7 3.8 16a2 2 0 0 0 1.74 3h12.92a2 2 0 0 0 1.74-3L13.7 4.7a2 2 0 0 0-3.4 0Z" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </span>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-rose-700">
              Assessment stopped
            </p>
            <h3 className="mt-2 text-2xl font-semibold">
              {safetyStopReason?.startsWith("Positive pre-check")
                ? "The camera has not been started"
                : "The movement check has been stopped"}
            </h3>
            <p className="mx-auto mt-3 max-w-xl leading-6 text-slate-600">
              Do not perform the chair-stand check. Contact your care team for advice. If symptoms are severe or worsening, use your local urgent or emergency service.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setAnswers(INITIAL_SAFETY_ANSWERS);
                  setSafetyStopReason(null);
                  setView("safety");
                }}
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
              >
                Review answers
              </button>
              {onCancel && (
                <button
                  type="button"
                  onClick={cancelAssessment}
                  className="rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2"
                >
                  Exit check
                </button>
              )}
            </div>
          </div>
        )}

        {["camera", "ready", "countdown", "active"].includes(view) && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(270px,0.55fr)]">
            <div>
              <div className="relative aspect-video overflow-hidden rounded-3xl bg-slate-950 shadow-inner">
                {captureMode === "camera" ? (
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    aria-label="Mirrored camera preview"
                    className="h-full w-full scale-x-[-1] object-contain"
                  />
                ) : (
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_#1e3a46_0,_#0f172a_58%,_#020617_100%)]">
                    <div className="absolute inset-x-0 bottom-[8%] h-px bg-teal-300/20" />
                    <div className="absolute bottom-[8%] left-[20%] h-[35%] w-[18%] border-b-4 border-l-4 border-r-4 border-slate-400/30" />
                  </div>
                )}
                <canvas
                  ref={canvasRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full scale-x-[-1]"
                />

                <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold backdrop-blur ${
                      captureMode === "demo"
                        ? "bg-amber-300 text-amber-950"
                        : cameraStatus === "ready"
                          ? quality.valid
                            ? "bg-teal-300/95 text-teal-950"
                            : "bg-amber-300/95 text-amber-950"
                          : "bg-slate-900/80 text-white"
                    }`}
                  >
                    <StatusIcon good={captureMode === "demo" || quality.valid} />
                    {captureMode === "demo" ? "Synthetic demo" : quality.message}
                  </span>
                  {view === "active" && (
                    <span className="rounded-full bg-slate-950/85 px-4 py-2 font-mono text-xl font-semibold tabular-nums text-white backdrop-blur">
                      {Math.ceil(remainingSeconds)}s
                    </span>
                  )}
                </div>

                {captureMode === "camera" &&
                  (cameraStatus === "requesting" || cameraStatus === "loading") && (
                    <div className="absolute inset-0 grid place-items-center bg-slate-950/70 p-6 text-center text-white backdrop-blur-sm">
                      <div>
                        <span className="mx-auto block h-9 w-9 animate-spin rounded-full border-2 border-white/25 border-t-teal-300" />
                        <p className="mt-4 font-semibold">
                          {cameraStatus === "requesting"
                            ? "Waiting for camera permission"
                            : "Loading pose tracking on this device"}
                        </p>
                        <p className="mt-1 text-sm text-slate-300">Video stays in this browser.</p>
                      </div>
                    </div>
                  )}

                {view === "countdown" && countdown !== null && (
                  <div className="absolute inset-0 grid place-items-center bg-slate-950/30 backdrop-blur-[2px]">
                    <div aria-live="assertive" className="grid h-28 w-28 place-items-center rounded-full border-4 border-teal-300 bg-slate-950/90 text-6xl font-bold text-white shadow-2xl">
                      {countdown}
                    </div>
                  </div>
                )}

                {view === "active" && isPaused && (
                  <div className="absolute inset-0 grid place-items-center bg-slate-950/80 p-6 text-center text-white backdrop-blur-sm">
                    <div>
                      <p className="text-2xl font-semibold">Check paused</p>
                      <p className="mt-2 text-sm text-slate-300">Return to this tab to continue. Hidden time is not counted.</p>
                    </div>
                  </div>
                )}
              </div>

              {captureMode === "demo" && (
                <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900">
                  Synthetic demonstration: the pose and results are generated examples. They are not observations about the person using this device.
                </p>
              )}

              {notice && (
                <p aria-live="polite" className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
                  {notice}
                </p>
              )}

              {cameraError && (
                <div role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
                  <p className="font-semibold">Camera setup did not complete</p>
                  <p className="mt-1 leading-5">{cameraError}</p>
                </div>
              )}
            </div>

            <aside className="flex flex-col rounded-3xl border border-slate-200 bg-slate-50 p-5 sm:p-6">
              {view === "camera" && cameraStatus !== "error" && cameraStatus !== "ready" && (
                <>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Camera setup</p>
                  <h3 className="mt-2 text-xl font-semibold">Create a clear side view</h3>
                  <ul className="mt-5 space-y-3 text-sm leading-5 text-slate-600">
                    {[
                      "Use a stable chair against a wall.",
                      "Place the camera at roughly hip height.",
                      "Keep your shoulders, hips, knees and feet visible.",
                      "Clear the floor and have support nearby if normally used.",
                    ].map((item) => (
                      <li key={item} className="flex gap-2.5">
                        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-teal-100 text-teal-800">✓</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-6">
                    <button
                      type="button"
                      onClick={startCamera}
                      disabled={cameraStatus === "requesting" || cameraStatus === "loading"}
                      className="w-full rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
                    >
                      {cameraStatus === "requesting" || cameraStatus === "loading"
                        ? "Setting up camera…"
                        : "Allow camera and check framing"}
                    </button>
                    <button
                      type="button"
                      onClick={activateDemo}
                      className="mt-2 w-full rounded-xl px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
                    >
                      Use synthetic demo instead
                    </button>
                  </div>
                </>
              )}

              {cameraStatus === "error" && view === "camera" && (
                <>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-700">Setup unavailable</p>
                  <h3 className="mt-2 text-xl font-semibold">Choose how to continue</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    Retry after checking browser permission, or run an explicitly synthetic walkthrough of the same interface.
                  </p>
                  <div className="mt-auto space-y-2 pt-6">
                    <button
                      type="button"
                      onClick={startCamera}
                      className="w-full rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2"
                    >
                      Try camera again
                    </button>
                    <button
                      type="button"
                      onClick={activateDemo}
                      className="w-full rounded-xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm font-semibold text-amber-900 hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2"
                    >
                      Run synthetic demo
                    </button>
                  </div>
                </>
              )}

              {(view === "ready" || view === "countdown") && (
                <>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
                    {captureMode === "demo" ? "Synthetic walkthrough" : "Framing check"}
                  </p>
                  <h3 className="mt-2 text-xl font-semibold">
                    {captureMode === "demo" ? "Demo pose is ready" : quality.message}
                  </h3>
                  <div className={`mt-4 flex items-center gap-3 rounded-2xl border p-3 ${quality.valid ? "border-teal-200 bg-teal-50 text-teal-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/80">
                      <StatusIcon good={quality.valid} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">
                        {captureMode === "demo" ? "Simulation ready" : "Capture quality"}
                      </p>
                      <p className="text-xs">
                        {captureMode === "demo"
                          ? "Generated pose — not a capture-confidence score"
                          : `${Math.round(quality.score * 100)}% confidence before starting`}
                      </p>
                    </div>
                  </div>
                  <ol className="mt-5 space-y-3 text-sm leading-5 text-slate-600">
                    <li><span className="font-semibold text-slate-900">1.</span> Start fully seated, arms clear of your thighs.</li>
                    <li><span className="font-semibold text-slate-900">2.</span> Stand tall, then sit with control.</li>
                    <li><span className="font-semibold text-slate-900">3.</span> Repeat at a safe pace until time ends.</li>
                  </ol>
                  <div className="mt-auto pt-6">
                    <button
                      type="button"
                      onClick={beginCountdown}
                      disabled={view === "countdown" || !quality.valid}
                      className="w-full rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {view === "countdown" ? "Starting…" : "Start 30-second check"}
                    </button>
                  </div>
                </>
              )}

              {view === "active" && (
                <>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Check in progress</p>
                  <h3 aria-live="polite" className="mt-2 text-xl font-semibold">
                    {phaseInstruction[livePhase]}
                  </h3>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Valid stands</p>
                      <p className="mt-1 text-4xl font-semibold tabular-nums text-slate-950">{liveRepetitions}</p>
                    </div>
                    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Partial</p>
                      <p className="mt-1 text-4xl font-semibold tabular-nums text-slate-950">{livePartialRepetitions}</p>
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="flex justify-between text-xs font-semibold text-slate-500">
                      <span>Time</span>
                      <span>{Math.ceil(remainingSeconds)} seconds left</span>
                    </div>
                    <progress
                      aria-label="Time remaining"
                      max={ASSESSMENT_SECONDS}
                      value={remainingSeconds}
                      className="mt-2 h-2 w-full overflow-hidden rounded-full accent-teal-500"
                    />
                  </div>
                  <p className="mt-4 flex items-start gap-2 rounded-xl bg-white p-3 text-xs leading-5 text-slate-600 ring-1 ring-slate-200">
                    <span className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${quality.valid ? "bg-teal-500" : "bg-amber-500"}`} />
                    {quality.message}. Stop immediately if you feel dizzy, breathless, unsteady or have chest pain.
                  </p>
                  <div className="mt-auto space-y-2 pt-5">
                    <button
                      type="button"
                      onClick={() =>
                        stopForSafety(
                          "Safety symptom reported during the movement check; no metrics were produced",
                        )
                      }
                      className="w-full rounded-xl border border-rose-200 bg-white px-5 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2"
                    >
                      Stop check — I have symptoms
                    </button>
                    <button
                      type="button"
                      onClick={cancelAssessment}
                      className="w-full rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
                    >
                      Cancel without a result
                    </button>
                  </div>
                </>
              )}
            </aside>
          </div>
        )}

        {view === "results" && result && (
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Check complete</p>
                <h3 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Functional signal captured</h3>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                  These movement metrics are evidence for clinician review. They do not diagnose weakness or measure muscle mass.
                </p>
              </div>
              <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${result.source === "demo" ? "bg-amber-100 text-amber-900" : "bg-teal-100 text-teal-900"}`}>
                {result.source === "demo" ? "Synthetic demo result" : "On-device camera result"}
              </span>
            </div>

            {result.source === "demo" && (
              <div role="note" className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-900">
                This entire result is simulated for product demonstration. It must not be placed in a patient record or used for care.
              </div>
            )}

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Valid stands</p>
                <p className="mt-2 text-3xl font-semibold tabular-nums">{result.validRepetitions}</p>
                {baselineRepetitions !== undefined && (
                  <p className={`mt-1 text-sm font-semibold ${result.validRepetitions < baselineRepetitions ? "text-rose-700" : "text-teal-700"}`}>
                    {result.validRepetitions - baselineRepetitions > 0 ? "+" : ""}
                    {result.validRepetitions - baselineRepetitions} vs baseline ({baselineRepetitions})
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Median stand time</p>
                <p className="mt-2 text-3xl font-semibold tabular-nums">{result.medianStandTimeSeconds.toFixed(2)}s</p>
                <p className="mt-1 text-sm text-slate-500">Seated transition to full stand</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pace change</p>
                <p className="mt-2 text-3xl font-semibold tabular-nums">{result.paceChangePercent > 0 ? "+" : ""}{result.paceChangePercent.toFixed(1)}%</p>
                <p className="mt-1 text-sm text-slate-500">Later stands compared with earlier</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {result.source === "demo" ? "Simulation status" : "Capture confidence"}
                </p>
                <p className="mt-2 text-3xl font-semibold tabular-nums">
                  {result.source === "demo"
                    ? "Synthetic"
                    : `${Math.round(result.captureConfidence * 100)}%`}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {result.source === "demo"
                    ? "No live capture confidence"
                    : `${result.partialRepetitions} partial · possible hand support ${result.usedHands ? "observed" : "not observed"}`}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setCameraStatus("idle");
                  setCaptureMode("camera");
                  setQuality(INITIAL_QUALITY);
                  setNotice(null);
                  setSafetyStopReason(null);
                  setAnswers(INITIAL_SAFETY_ANSWERS);
                  setView("safety");
                }}
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
              >
                Start a new check
              </button>
              {onCancel && (
                <button
                  type="button"
                  onClick={cancelAssessment}
                  className="rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export { FunctionalCameraCheck };
