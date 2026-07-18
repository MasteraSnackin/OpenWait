"use client";

import type {
  FaceLandmarker,
  NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import {
  AlertTriangle,
  Camera,
  Check,
  Eye,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

export type ConfirmedFaceCheckIn = {
  selfReportedFeeling:
    | "calm"
    | "low"
    | "anxious"
    | "uncomfortable"
    | "other";
  selfReportedNote: string;
  observedMovements: {
    browMovement: "observed" | "not_observed" | "unsure";
    mouthCornerMovement: "observed" | "not_observed" | "unsure";
    eyeClosure: "observed" | "not_observed" | "unsure";
  };
  source: "patient_confirmed_camera" | "patient_confirmed_self_report";
};

export const FACE_CHECK_IN_LIMITATIONS_ID =
  "nextsignal-face-check-in-limitations";
export const FACE_CHECK_IN_PRIVACY_ID = "nextsignal-face-check-in-privacy";
export const FACE_CHECK_IN_DESCRIPTION_IDS = `${FACE_CHECK_IN_LIMITATIONS_ID} ${FACE_CHECK_IN_PRIVACY_ID}`;

type FaceCheckInProps = {
  onComplete(result: ConfirmedFaceCheckIn): void;
  onCancel(): void;
};

type Feeling = ConfirmedFaceCheckIn["selfReportedFeeling"];
type Movements = ConfirmedFaceCheckIn["observedMovements"];
type MovementStatus = Movements[keyof Movements];
type ResultSource = ConfirmedFaceCheckIn["source"];
type Stage = "intro" | "camera" | "capturing" | "review";
type CameraStatus = "idle" | "loading" | "connecting" | "ready" | "error";
type FaceStatus = "checking" | "none" | "one" | "multiple" | "framing";

type FeatureSample = {
  browDistance: number;
  mouthWidth: number;
  mouthCornerHeight: number;
  eyeOpenness: number;
};

type CaptureSession = {
  startedAt: number;
  totalFrames: number;
  validFrames: number;
  multipleFaceFrames: number;
  baselineCount: number;
  baselineBrowTotal: number;
  baselineMouthWidthTotal: number;
  baselineMouthHeightTotal: number;
  baselineEyeTotal: number;
  maximumBrowDelta: number;
  maximumMouthDelta: number;
  currentClosedRun: number;
  maximumClosedRun: number;
};

const WASM_BASE_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm";
const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const CAPTURE_DURATION_MS = 7_000;
const BASELINE_DURATION_MS = 1_500;
const INFERENCE_INTERVAL_MS = 75;

const EMPTY_MOVEMENTS: Movements = {
  browMovement: "unsure",
  mouthCornerMovement: "unsure",
  eyeClosure: "unsure",
};

const MOVEMENT_STATUSES: Array<{
  value: MovementStatus;
  label: string;
}> = [
  { value: "observed", label: "Observed" },
  { value: "not_observed", label: "Not observed" },
  { value: "unsure", label: "Unsure" },
];

const FEELINGS: Array<{ value: Feeling; label: string }> = [
  { value: "calm", label: "Calm" },
  { value: "low", label: "Low" },
  { value: "anxious", label: "Anxious" },
  { value: "uncomfortable", label: "Uncomfortable" },
  { value: "other", label: "Other" },
];

const MOVEMENT_CHOICES: Array<{
  key: keyof Movements;
  label: string;
  detail: string;
}> = [
  {
    key: "browMovement",
    label: "Brow movement was visible",
    detail: "A change in brow position relative to the eyes",
  },
  {
    key: "mouthCornerMovement",
    label: "Mouth-corner movement was visible",
    detail: "A change in mouth width or corner position",
  },
  {
    key: "eyeClosure",
    label: "Eye closure was visible",
    detail: "Both eyes closed and reopened during the guided step",
  },
];

function clamp(value: number, minimum = 0, maximum = 1) {
  return Math.min(maximum, Math.max(minimum, value));
}

function distance(first: NormalizedLandmark, second: NormalizedLandmark) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

function isFaceWellFramed(landmarks: NormalizedLandmark[]) {
  if (landmarks.length < 455) return false;

  const forehead = landmarks[10];
  const chin = landmarks[152];
  const leftEdge = landmarks[234];
  const rightEdge = landmarks[454];
  if (!forehead || !chin || !leftEdge || !rightEdge) return false;

  const faceWidth = distance(leftEdge, rightEdge);
  const faceHeight = distance(forehead, chin);
  const centreX = (leftEdge.x + rightEdge.x) / 2;
  const centreY = (forehead.y + chin.y) / 2;

  return (
    faceWidth >= 0.18 &&
    faceWidth <= 0.72 &&
    faceHeight >= 0.24 &&
    faceHeight <= 0.88 &&
    centreX > 0.2 &&
    centreX < 0.8 &&
    centreY > 0.2 &&
    centreY < 0.78 &&
    forehead.y > 0.025 &&
    chin.y < 0.975
  );
}

function extractFeatures(
  landmarks: NormalizedLandmark[],
): FeatureSample | null {
  if (landmarks.length < 455) return null;

  const faceWidth = distance(landmarks[234], landmarks[454]);
  if (faceWidth < 0.001) return null;

  const leftEyeWidth = distance(landmarks[33], landmarks[133]);
  const rightEyeWidth = distance(landmarks[362], landmarks[263]);
  if (leftEyeWidth < 0.001 || rightEyeWidth < 0.001) return null;

  const leftEyeHeight =
    (distance(landmarks[159], landmarks[145]) +
      distance(landmarks[158], landmarks[153])) /
    2;
  const rightEyeHeight =
    (distance(landmarks[386], landmarks[374]) +
      distance(landmarks[385], landmarks[380])) /
    2;

  const browDistance =
    (distance(landmarks[105], landmarks[159]) +
      distance(landmarks[334], landmarks[386])) /
    (2 * faceWidth);
  const mouthWidth = distance(landmarks[61], landmarks[291]) / faceWidth;
  const mouthCentreY = (landmarks[13].y + landmarks[14].y) / 2;
  const mouthCornerHeight =
    ((landmarks[61].y + landmarks[291].y) / 2 - mouthCentreY) /
    faceWidth;
  const eyeOpenness =
    (leftEyeHeight / leftEyeWidth + rightEyeHeight / rightEyeWidth) / 2;

  if (
    ![browDistance, mouthWidth, mouthCornerHeight, eyeOpenness].every(
      Number.isFinite,
    )
  ) {
    return null;
  }

  return { browDistance, mouthWidth, mouthCornerHeight, eyeOpenness };
}

function instructionForElapsed(elapsed: number) {
  if (elapsed < BASELINE_DURATION_MS) {
    return "Look naturally at the camera";
  }
  if (elapsed < 3_500) {
    return "If comfortable, raise and relax your eyebrows once";
  }
  if (elapsed < 5_500) {
    return "If comfortable, move and relax your mouth corners once";
  }
  return "If comfortable, close and reopen both eyes once";
}

function sourceLabel(source: ResultSource) {
  if (source === "patient_confirmed_camera") return "On-device observation";
  return "Self-report only";
}

export function FaceCheckIn({ onComplete, onCancel }: FaceCheckInProps) {
  const id = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const trackListenerCleanupRef = useRef<(() => void) | null>(null);
  const operationRef = useRef(0);
  const mountedRef = useRef(true);
  const lastInferenceRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const lastFaceStatusRef = useRef<FaceStatus>("checking");
  const lastProgressUpdateRef = useRef(0);
  const captureSessionRef = useRef<CaptureSession | null>(null);

  const [stage, setStage] = useState<Stage>("intro");
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [note, setNote] = useState("");
  const [consented, setConsented] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lifecycleNotice, setLifecycleNotice] = useState<string | null>(null);
  const [faceStatus, setFaceStatus] = useState<FaceStatus>("checking");
  const [remainingSeconds, setRemainingSeconds] = useState(7);
  const [captureInstruction, setCaptureInstruction] = useState(
    "Look naturally at the camera",
  );
  const [movements, setMovements] =
    useState<Movements>(EMPTY_MOVEMENTS);
  const [resultSource, setResultSource] =
    useState<ResultSource>("patient_confirmed_self_report");
  const [confirmed, setConfirmed] = useState(false);

  const releaseResources = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    captureSessionRef.current = null;
    const removeTrackListeners = trackListenerCleanupRef.current;
    trackListenerCleanupRef.current = null;
    removeTrackListeners?.();
    stopStream(streamRef.current);
    streamRef.current = null;
    try {
      landmarkerRef.current?.close();
    } catch {
      // The model may already have closed after a browser or camera failure.
    }
    landmarkerRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const invalidateAndRelease = useCallback(() => {
    operationRef.current += 1;
    releaseResources();
  }, [releaseResources]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationRef.current += 1;
      releaseResources();
    };
  }, [releaseResources]);

  const stopCameraWithoutResult = useCallback(
    (message: string) => {
      invalidateAndRelease();
      setCameraStatus("idle");
      setCameraError(null);
      setLifecycleNotice(message);
      setConfirmed(false);
      setStage("intro");
    },
    [invalidateAndRelease],
  );

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "hidden" &&
        (stage === "camera" || stage === "capturing")
      ) {
        stopCameraWithoutResult(
          "The camera check stopped when this page was hidden. No facial-movement result was created. Review your self-report or consent again to restart.",
        );
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [stage, stopCameraWithoutResult]);

  const enterReview = useCallback(
    (source: ResultSource, observed: Movements) => {
      setResultSource(source);
      setMovements(observed);
      setConfirmed(false);
      setCameraError(null);
      setStage("review");
    },
    [],
  );

  const finishCapture = useCallback(
    (session: CaptureSession) => {
      const validRatio =
        session.totalFrames > 0
          ? session.validFrames / session.totalFrames
          : 0;
      const frameVolume = Math.min(1, session.totalFrames / 28);
      const confidence =
        Math.round(clamp(validRatio * frameVolume) * 100) / 100;

      if (session.multipleFaceFrames > 0) {
        setCameraError(
          "More than one face entered the frame. No movement result was created. Try again with one person in view.",
        );
        setStage("camera");
        setCameraStatus("ready");
        return false;
      }

      if (session.baselineCount < 4 || confidence < 0.6) {
        setCameraError(
          "Capture quality was too low to record movement. Centre one face in good light, then try again or continue manually.",
        );
        setStage("camera");
        setCameraStatus("ready");
        return false;
      }

      const observed: Movements = {
        browMovement:
          session.maximumBrowDelta >= 0.012 ? "observed" : "not_observed",
        mouthCornerMovement:
          session.maximumMouthDelta >= 0.018
            ? "observed"
            : "not_observed",
        eyeClosure:
          session.maximumClosedRun >= 2 ? "observed" : "not_observed",
      };

      releaseResources();
      enterReview("patient_confirmed_camera", observed);
      return true;
    },
    [enterReview, releaseResources],
  );

  const startDetectionLoop = useCallback(
    (operation: number) => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      lastInferenceRef.current = 0;
      lastVideoTimeRef.current = -1;
      lastProgressUpdateRef.current = 0;

      const updateFaceStatus = (status: FaceStatus) => {
        if (lastFaceStatusRef.current !== status) {
          lastFaceStatusRef.current = status;
          setFaceStatus(status);
        }
      };

      const frame = (timestamp: number) => {
        if (
          !mountedRef.current ||
          operationRef.current !== operation ||
          !videoRef.current ||
          !landmarkerRef.current
        ) {
          return;
        }

        const session = captureSessionRef.current;
        if (session) {
          const elapsed = timestamp - session.startedAt;
          if (timestamp - lastProgressUpdateRef.current >= 100) {
            lastProgressUpdateRef.current = timestamp;
            setRemainingSeconds(
              Math.max(0, Math.ceil((CAPTURE_DURATION_MS - elapsed) / 1_000)),
            );
            setCaptureInstruction(instructionForElapsed(elapsed));
          }

          if (elapsed >= CAPTURE_DURATION_MS) {
            captureSessionRef.current = null;
            const completed = finishCapture(session);
            if (!completed) {
              animationFrameRef.current = requestAnimationFrame(frame);
            }
            return;
          }
        }

        const video = videoRef.current;
        if (
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          video.currentTime !== lastVideoTimeRef.current &&
          timestamp - lastInferenceRef.current >= INFERENCE_INTERVAL_MS
        ) {
          lastInferenceRef.current = timestamp;
          lastVideoTimeRef.current = video.currentTime;

          try {
            const result = landmarkerRef.current.detectForVideo(video, timestamp);
            const faces = result.faceLandmarks;
            const activeSession = captureSessionRef.current;
            if (activeSession) activeSession.totalFrames += 1;

            if (faces.length === 0) {
              updateFaceStatus("none");
            } else if (faces.length > 1) {
              updateFaceStatus("multiple");
              if (activeSession) activeSession.multipleFaceFrames += 1;
            } else if (!isFaceWellFramed(faces[0])) {
              updateFaceStatus("framing");
            } else {
              updateFaceStatus("one");
              const feature = extractFeatures(faces[0]);
              if (activeSession && feature) {
                activeSession.validFrames += 1;
                const elapsed = timestamp - activeSession.startedAt;

                if (elapsed < BASELINE_DURATION_MS) {
                  activeSession.baselineCount += 1;
                  activeSession.baselineBrowTotal += feature.browDistance;
                  activeSession.baselineMouthWidthTotal += feature.mouthWidth;
                  activeSession.baselineMouthHeightTotal +=
                    feature.mouthCornerHeight;
                  activeSession.baselineEyeTotal += feature.eyeOpenness;
                } else if (activeSession.baselineCount > 0) {
                  const count = activeSession.baselineCount;
                  const baselineBrow =
                    activeSession.baselineBrowTotal / count;
                  const baselineMouthWidth =
                    activeSession.baselineMouthWidthTotal / count;
                  const baselineMouthHeight =
                    activeSession.baselineMouthHeightTotal / count;
                  const baselineEye =
                    activeSession.baselineEyeTotal / count;

                  if (elapsed < 3_500) {
                    activeSession.maximumBrowDelta = Math.max(
                      activeSession.maximumBrowDelta,
                      Math.abs(feature.browDistance - baselineBrow),
                    );
                  } else if (elapsed < 5_500) {
                    activeSession.maximumMouthDelta = Math.max(
                      activeSession.maximumMouthDelta,
                      Math.abs(feature.mouthWidth - baselineMouthWidth),
                      Math.abs(
                        feature.mouthCornerHeight - baselineMouthHeight,
                      ),
                    );
                  } else if (feature.eyeOpenness < baselineEye * 0.62) {
                    activeSession.currentClosedRun += 1;
                    activeSession.maximumClosedRun = Math.max(
                      activeSession.maximumClosedRun,
                      activeSession.currentClosedRun,
                    );
                  } else {
                    activeSession.currentClosedRun = 0;
                  }
                }
              }
            }
          } catch {
            setCameraError(
              "Local face tracking stopped unexpectedly. No movement result was created. Retry or continue manually.",
            );
            setCameraStatus("error");
            setStage("camera");
            releaseResources();
            return;
          }
        }

        animationFrameRef.current = requestAnimationFrame(frame);
      };

      animationFrameRef.current = requestAnimationFrame(frame);
    },
    [finishCapture, releaseResources],
  );

  useEffect(() => {
    if (
      (stage !== "camera" && stage !== "capturing") ||
      cameraStatus !== "connecting" ||
      !videoRef.current ||
      !streamRef.current
    ) {
      return;
    }

    const video = videoRef.current;
    const stream = streamRef.current;
    const operation = operationRef.current;
    let cancelled = false;
    let started = false;
    video.srcObject = stream;

    const markReady = () => {
      if (
        cancelled ||
        started ||
        !mountedRef.current ||
        operationRef.current !== operation ||
        video.videoWidth === 0
      ) {
        return;
      }
      started = true;
      lastFaceStatusRef.current = "checking";
      setFaceStatus("checking");
      setCameraStatus("ready");
      startDetectionLoop(operation);
    };

    video.addEventListener("loadeddata", markReady);
    video.addEventListener("canplay", markReady);
    void video.play().then(markReady).catch(() => {
      if (
        !cancelled &&
        mountedRef.current &&
        operationRef.current === operation
      ) {
        setCameraError(
          "The camera opened but video playback was blocked. Retry or continue manually.",
        );
        setCameraStatus("error");
        releaseResources();
      }
    });

    return () => {
      cancelled = true;
      video.removeEventListener("loadeddata", markReady);
      video.removeEventListener("canplay", markReady);
    };
  }, [cameraStatus, releaseResources, stage, startDetectionLoop]);

  const startCamera = useCallback(async () => {
    if (!feeling || !consented) return;

    const operation = operationRef.current + 1;
    operationRef.current = operation;
    releaseResources();
    setCameraError(null);
    setLifecycleNotice(null);
    setCameraStatus("loading");
    setFaceStatus("checking");
    setStage("camera");

    let createdLandmarker: FaceLandmarker | null = null;
    let createdStream: MediaStream | null = null;

    const isStale = () =>
      !mountedRef.current || operationRef.current !== operation;
    const stopIfPageHidden = () => {
      if (document.visibilityState !== "hidden") return false;
      try {
        createdLandmarker?.close();
      } catch {
        // A partially created model may already have closed.
      }
      createdLandmarker = null;
      stopStream(createdStream);
      createdStream = null;
      stopCameraWithoutResult(
        "The camera check stopped when this page was hidden. No facial-movement result was created. Review your self-report or consent again to restart.",
      );
      return true;
    };

    try {
      if (stopIfPageHidden()) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("camera unavailable");
      }

      const visionModule = await import("@mediapipe/tasks-vision");
      if (isStale()) return;
      if (stopIfPageHidden()) return;

      const fileset = await visionModule.FilesetResolver.forVisionTasks(
        WASM_BASE_URL,
      );
      if (isStale()) return;
      if (stopIfPageHidden()) return;

      const options = {
        baseOptions: {
          modelAssetPath: FACE_MODEL_URL,
          delegate: "GPU" as const,
        },
        runningMode: "VIDEO" as const,
        numFaces: 2,
        minFaceDetectionConfidence: 0.62,
        minFacePresenceConfidence: 0.62,
        minTrackingConfidence: 0.58,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      };

      try {
        createdLandmarker =
          await visionModule.FaceLandmarker.createFromOptions(fileset, options);
      } catch {
        if (isStale()) return;
        if (stopIfPageHidden()) return;
        createdLandmarker =
          await visionModule.FaceLandmarker.createFromOptions(fileset, {
            ...options,
            baseOptions: {
              modelAssetPath: FACE_MODEL_URL,
              delegate: "CPU",
            },
          });
      }

      if (isStale()) {
        createdLandmarker.close();
        return;
      }
      if (stopIfPageHidden()) return;
      landmarkerRef.current = createdLandmarker;
      createdLandmarker = null;

      if (stopIfPageHidden()) return;
      createdStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: "user",
          width: { ideal: 1_280 },
          height: { ideal: 720 },
        },
      });

      if (isStale()) {
        stopStream(createdStream);
        return;
      }
      if (stopIfPageHidden()) return;
      const activeStream = createdStream;
      const handleTrackEnded = () => {
        if (operationRef.current !== operation) return;
        stopCameraWithoutResult(
          "Camera access ended before the check completed. No facial-movement result was created. Review your self-report or consent again to restart.",
        );
      };
      activeStream
        .getTracks()
        .forEach((track) => track.addEventListener("ended", handleTrackEnded));
      trackListenerCleanupRef.current = () => {
        activeStream
          .getTracks()
          .forEach((track) =>
            track.removeEventListener("ended", handleTrackEnded),
          );
      };
      streamRef.current = createdStream;
      createdStream = null;
      if (stopIfPageHidden()) return;
      setCameraStatus("connecting");
    } catch {
      createdLandmarker?.close();
      stopStream(createdStream);
      if (isStale()) return;
      releaseResources();
      setCameraStatus("error");
      setCameraError(
        "Camera setup did not complete. Check browser permission and network access for the local model, or continue without the camera.",
      );
    }
  }, [consented, feeling, releaseResources, stopCameraWithoutResult]);

  const beginCapture = useCallback(() => {
    if (cameraStatus !== "ready" || faceStatus !== "one") return;

    setCameraError(null);
    setConfirmed(false);
    setRemainingSeconds(7);
    setCaptureInstruction("Look naturally at the camera");
    captureSessionRef.current = {
      startedAt: performance.now(),
      totalFrames: 0,
      validFrames: 0,
      multipleFaceFrames: 0,
      baselineCount: 0,
      baselineBrowTotal: 0,
      baselineMouthWidthTotal: 0,
      baselineMouthHeightTotal: 0,
      baselineEyeTotal: 0,
      maximumBrowDelta: 0,
      maximumMouthDelta: 0,
      currentClosedRun: 0,
      maximumClosedRun: 0,
    };
    setStage("capturing");
  }, [cameraStatus, faceStatus]);

  const useManualEntry = useCallback(() => {
    invalidateAndRelease();
    enterReview("patient_confirmed_self_report", EMPTY_MOVEMENTS);
  }, [enterReview, invalidateAndRelease]);

  const cancel = useCallback(() => {
    invalidateAndRelease();
    onCancel();
  }, [invalidateAndRelease, onCancel]);

  const changeFeeling = (value: Feeling) => {
    setFeeling(value);
    setConfirmed(false);
  };

  const changeNote = (value: string) => {
    setNote(value);
    setConfirmed(false);
  };

  const changeMovement = (key: keyof Movements, value: MovementStatus) => {
    setMovements((current) => ({ ...current, [key]: value }));
    setConfirmed(false);
  };

  const complete = () => {
    if (!feeling || !confirmed) return;
    invalidateAndRelease();
    onComplete({
      selfReportedFeeling: feeling,
      selfReportedNote: note.trim(),
      observedMovements: movements,
      source: resultSource,
    });
  };

  const faceStatusCopy: Record<FaceStatus, string> = {
    checking: "Checking the frame…",
    none: "No face detected — move into view",
    one: "One face centred",
    multiple: "More than one face detected — only one person can be in view",
    framing: "Centre your face and move slightly closer",
  };

  return (
    <section
      aria-labelledby={`${id}-title`}
      aria-describedby={FACE_CHECK_IN_DESCRIPTION_IDS}
      className="mx-auto w-full max-w-5xl overflow-hidden rounded-[28px] border border-slate-200 bg-white text-slate-950 shadow-[0_24px_80px_rgba(15,23,42,0.14)]"
    >
      <header className="border-b border-slate-200 bg-slate-950 px-5 py-5 text-white sm:px-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-teal-400 text-slate-950">
              <UserRound aria-hidden="true" size={22} />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-300">
                Optional check-in
              </p>
              <h2 id={`${id}-title`} className="text-lg font-semibold sm:text-xl">
                Self-report with facial-movement cues
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={cancel}
            aria-label="Close face check-in"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-teal-300"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        <p
          id={FACE_CHECK_IN_LIMITATIONS_ID}
          className="mt-4 max-w-3xl text-sm leading-6 text-slate-300"
        >
          This records what you say and, if you choose, three observable
          movements. It does not infer emotion, pain, anxiety, depression or
          clinical urgency from your face.
        </p>
        <p
          id={FACE_CHECK_IN_PRIVACY_ID}
          className="mt-2 max-w-3xl text-xs leading-5 text-slate-400"
        >
          After consent, the browser downloads pinned MediaPipe software and a
          face-landmark model from jsDelivr and Google-hosted asset services.
          Camera frames and landmarks stay in this browser and are not uploaded.
        </p>
      </header>

      <p className="sr-only" aria-live="polite">
        {stage === "review"
          ? "Check-in ready for patient review and confirmation."
          : stage === "camera" && cameraStatus === "ready"
            ? "Camera ready. Centre one face in the guide before starting."
            : ""}
      </p>

      <div className="p-5 sm:p-8">
        {stage === "intro" && (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
            <div>
              {lifecycleNotice && (
                <div
                  role="status"
                  className="mb-6 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                    size={18}
                  />
                  <p className="leading-5">{lifecycleNotice}</p>
                </div>
              )}
              <SelfReportFields
                id={id}
                feeling={feeling}
                note={note}
                onFeelingChange={changeFeeling}
                onNoteChange={changeNote}
              />

              <div className="mt-7 rounded-2xl border border-teal-200 bg-teal-50 p-4">
                <label
                  htmlFor={`${id}-consent`}
                  className="flex cursor-pointer items-start gap-3"
                >
                  <input
                    id={`${id}-consent`}
                    type="checkbox"
                    checked={consented}
                    onChange={(event) => setConsented(event.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-teal-700"
                  />
                  <span>
                    <span className="block font-semibold text-teal-950">
                      I consent to camera access and local landmark processing
                    </span>
                    <span className="mt-1 block text-sm leading-5 text-teal-900">
                      Camera access starts only after you choose “Set up camera”.
                      The browser then downloads MediaPipe Tasks Vision 0.10.35
                      from jsDelivr and the face-landmarker v1 model from a
                      Google-hosted asset service. Camera frames and landmarks
                      are not sent to those services or the app server. No
                      photograph, video, face template, embedding or identity
                      record is created.
                    </span>
                  </span>
                </label>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={!feeling || !consented}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Camera aria-hidden="true" size={18} />
                  Set up camera
                </button>
                <button
                  type="button"
                  onClick={useManualEntry}
                  disabled={!feeling}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 disabled:cursor-not-allowed"
                >
                  Continue with self-report only
                </button>
              </div>
              {!feeling && (
                <p className="mt-3 text-sm text-slate-500">
                  Select how you feel before continuing.
                </p>
              )}
            </div>

            <aside className="rounded-3xl border border-slate-200 bg-slate-50 p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white text-teal-700 shadow-sm ring-1 ring-slate-200">
                  <ShieldCheck aria-hidden="true" size={21} />
                </span>
                <h3 className="text-lg font-semibold">Boundaries</h3>
              </div>
              <ul className="mt-5 space-y-4 text-sm leading-5 text-slate-600">
                <li className="flex gap-2.5">
                  <Check className="mt-0.5 shrink-0 text-teal-700" size={17} />
                  Your selected feeling is a self-report, not a camera result.
                </li>
                <li className="flex gap-2.5">
                  <Check className="mt-0.5 shrink-0 text-teal-700" size={17} />
                  The camera checks only brow movement, mouth-corner movement
                  and eye closure.
                </li>
                <li className="flex gap-2.5">
                  <Check className="mt-0.5 shrink-0 text-teal-700" size={17} />
                  You review and correct every movement before anything can be
                  submitted.
                </li>
                <li className="flex gap-2.5">
                  <LockKeyhole
                    className="mt-0.5 shrink-0 text-teal-700"
                    size={17}
                  />
                  Landmark processing stays in this browser and is discarded
                  when the check ends.
                </li>
              </ul>
              <div className="mt-6 border-t border-slate-200 pt-5">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-600">
                  Camera is optional
                </p>
                <p className="mt-2 text-sm leading-5 text-slate-600">
                  Self-report-only mode leaves every facial movement as “unsure”
                  until you explicitly review it. No facial movement is inferred.
                </p>
              </div>
            </aside>
          </div>
        )}

        {(stage === "camera" || stage === "capturing") && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
            <div>
              <div className="relative aspect-video overflow-hidden rounded-3xl bg-slate-950 shadow-inner">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  aria-label="Mirrored live camera preview"
                  className="h-full w-full scale-x-[-1] object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[10%] rounded-[35%] border-2 border-white/65 shadow-[0_0_0_999px_rgba(2,6,23,0.18)]"
                />

                <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
                  <span
                    className={`max-w-[78%] rounded-full px-3 py-1.5 text-xs font-bold backdrop-blur ${
                      faceStatus === "one"
                        ? "bg-teal-300/95 text-teal-950"
                        : faceStatus === "multiple"
                          ? "bg-rose-200/95 text-rose-950"
                          : "bg-amber-300/95 text-amber-950"
                    }`}
                  >
                    {faceStatusCopy[faceStatus]}
                  </span>
                  {stage === "capturing" && (
                    <span className="rounded-full bg-slate-950/85 px-4 py-2 font-mono text-xl font-semibold tabular-nums text-white backdrop-blur">
                      {remainingSeconds}s
                    </span>
                  )}
                </div>

                {(cameraStatus === "loading" ||
                  cameraStatus === "connecting") && (
                  <div className="absolute inset-0 grid place-items-center bg-slate-950/78 p-6 text-center text-white backdrop-blur-sm">
                    <div>
                      <span className="mx-auto block h-9 w-9 animate-spin rounded-full border-2 border-white/25 border-t-teal-300" />
                      <p className="mt-4 font-semibold">
                        {cameraStatus === "loading"
                          ? "Loading local face landmarks"
                          : "Starting camera preview"}
                      </p>
                      <p className="mt-1 text-sm text-slate-300">
                        No image or identity record is created.
                      </p>
                    </div>
                  </div>
                )}

                {stage === "capturing" && (
                  <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-slate-950/88 px-4 py-3 text-center text-sm font-semibold text-white backdrop-blur">
                    <span aria-live="polite">{captureInstruction}</span>
                  </div>
                )}
              </div>

              {cameraError && (
                <div
                  role="alert"
                  className="mt-3 flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                    size={18}
                  />
                  <div>
                    <p className="font-semibold">No observation was saved</p>
                    <p className="mt-1 leading-5">{cameraError}</p>
                  </div>
                </div>
              )}
            </div>

            <aside className="flex flex-col rounded-3xl border border-slate-200 bg-slate-50 p-5 sm:p-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
                {stage === "capturing" ? "Guided observation" : "Camera setup"}
              </p>
              <h3 className="mt-2 text-xl font-semibold">
                {stage === "capturing"
                  ? "Follow each neutral movement prompt"
                  : "Keep one face in view"}
              </h3>

              {stage === "capturing" ? (
                <>
                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    The seven-second sequence compares visible landmark changes
                    with your starting position. It does not assign an emotion.
                  </p>
                  <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-[width] duration-100"
                      style={{
                        width: `${clamp((7 - remainingSeconds) / 7) * 100}%`,
                      }}
                    />
                  </div>
                  <p className="mt-3 text-xs leading-5 text-slate-500">
                    You can stop without producing a result at any time.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      captureSessionRef.current = null;
                      setStage("camera");
                      setCameraError(
                        "You stopped the observation. Nothing from that attempt was saved.",
                      );
                    }}
                    className="mt-auto rounded-xl border border-rose-200 bg-white px-5 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2"
                  >
                    Stop without a result
                  </button>
                </>
              ) : (
                <>
                  <ul className="mt-5 space-y-3 text-sm leading-5 text-slate-600">
                    <li className="flex gap-2.5">
                      <Check className="mt-0.5 shrink-0 text-teal-700" size={17} />
                      Sit in even light with your full face visible.
                    </li>
                    <li className="flex gap-2.5">
                      <Check className="mt-0.5 shrink-0 text-teal-700" size={17} />
                      Remove anything that obscures the brows, eyes or mouth if
                      comfortable to do so.
                    </li>
                    <li className="flex gap-2.5">
                      <Check className="mt-0.5 shrink-0 text-teal-700" size={17} />
                      Keep every other person outside the camera frame.
                    </li>
                  </ul>
                  <div className="mt-auto space-y-2 pt-6">
                    {cameraStatus === "error" ? (
                      <button
                        type="button"
                        onClick={startCamera}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2"
                      >
                        <RotateCcw aria-hidden="true" size={17} />
                        Try camera again
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={beginCapture}
                        disabled={cameraStatus !== "ready" || faceStatus !== "one"}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
                      >
                        <Eye aria-hidden="true" size={18} />
                        Start seven-second observation
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={useManualEntry}
                      className="w-full rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
                    >
                      Continue manually
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        invalidateAndRelease();
                        setCameraStatus("idle");
                        setCameraError(null);
                        setStage("intro");
                      }}
                      className="w-full rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
                    >
                      Back to consent
                    </button>
                  </div>
                </>
              )}
            </aside>
          </div>
        )}

        {stage === "review" && feeling && (
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
                  Patient review required
                </p>
                <h3 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Confirm or correct this check-in
                </h3>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                  The camera has not interpreted how you feel. Review the
                  self-report and each observable movement before submitting.
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                  resultSource === "patient_confirmed_camera"
                    ? "bg-teal-100 text-teal-950"
                    : "bg-slate-100 text-slate-800"
                }`}
              >
                {sourceLabel(resultSource)}
              </span>
            </div>

            <div className="mt-7 grid gap-7 lg:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5 sm:p-6">
                <SelfReportFields
                  id={`${id}-review`}
                  feeling={feeling}
                  note={note}
                  onFeelingChange={changeFeeling}
                  onNoteChange={changeNote}
                  compact
                />
              </div>

              <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5 sm:p-6">
                <h4 className="text-lg font-semibold">
                  Observable movements
                </h4>
                <p className="mt-1 text-sm leading-5 text-slate-600">
                  Correct any item that does not match what happened.
                </p>
                <div className="mt-5 space-y-3">
                  {MOVEMENT_CHOICES.map((choice) => {
                    const movementGroupId = `${id}-${choice.key}`;
                    return (
                      <fieldset
                        key={choice.key}
                        className="rounded-2xl border border-slate-200 bg-white p-4"
                      >
                        <legend className="px-1 text-sm font-semibold text-slate-900">
                          {choice.label}
                        </legend>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          {choice.detail}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {MOVEMENT_STATUSES.map((status) => {
                            const statusId = `${movementGroupId}-${status.value}`;
                            const selected =
                              movements[choice.key] === status.value;
                            return (
                              <label
                                key={status.value}
                                htmlFor={statusId}
                                className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition focus-within:ring-2 focus-within:ring-teal-600 focus-within:ring-offset-2 ${
                                  selected
                                    ? "border-teal-700 bg-teal-50 text-teal-900"
                                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                                }`}
                              >
                                <input
                                  id={statusId}
                                  type="radio"
                                  name={movementGroupId}
                                  value={status.value}
                                  checked={selected}
                                  onChange={() =>
                                    changeMovement(choice.key, status.value)
                                  }
                                  className="sr-only"
                                />
                                {status.label}
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    );
                  })}
                </div>
                {resultSource === "patient_confirmed_self_report" && (
                  <p className="mt-4 text-xs leading-5 text-slate-500">
                    No camera observation was made. Leave a movement as “unsure”
                    unless you can confirm it yourself.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-teal-200 bg-teal-50 p-4">
              <label
                htmlFor={`${id}-confirm`}
                className="flex cursor-pointer items-start gap-3"
              >
                <input
                  id={`${id}-confirm`}
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-teal-700"
                />
                <span className="text-sm font-semibold leading-6 text-teal-950">
                  I confirm that my self-report and the movement selections above
                  are correct. I understand that facial movement does not reveal
                  emotion, pain, anxiety or depression.
                </span>
              </label>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setConfirmed(false);
                  setStage("intro");
                }}
                className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
              >
                Change method
              </button>
              <button
                type="button"
                onClick={complete}
                disabled={!confirmed}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <ShieldCheck aria-hidden="true" size={18} />
                Submit patient-confirmed check-in
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

type SelfReportFieldsProps = {
  id: string;
  feeling: Feeling | null;
  note: string;
  onFeelingChange(value: Feeling): void;
  onNoteChange(value: string): void;
  compact?: boolean;
};

function SelfReportFields({
  id,
  feeling,
  note,
  onFeelingChange,
  onNoteChange,
  compact = false,
}: SelfReportFieldsProps) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
        Patient self-report
      </p>
      <fieldset className="mt-2">
        <legend
          className={`${compact ? "text-xl" : "text-2xl sm:text-3xl"} font-semibold tracking-tight`}
        >
          How do you feel right now?
        </legend>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Choose the closest description. This answer comes from you, not the
          camera.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {FEELINGS.map((option) => {
            const optionId = `${id}-feeling-${option.value}`;
            const selected = feeling === option.value;
            return (
              <label
                key={option.value}
                htmlFor={optionId}
                className={`cursor-pointer rounded-xl border px-4 py-2.5 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-teal-600 focus-within:ring-offset-2 ${
                  selected
                    ? "border-teal-700 bg-teal-50 text-teal-900"
                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                }`}
              >
                <input
                  id={optionId}
                  type="radio"
                  name={`${id}-feeling`}
                  value={option.value}
                  checked={selected}
                  onChange={() => onFeelingChange(option.value)}
                  className="sr-only"
                />
                {option.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <label htmlFor={`${id}-note`} className="mt-5 block">
        <span className="text-sm font-semibold text-slate-900">
          Add context <span className="font-normal text-slate-500">(optional)</span>
        </span>
        <textarea
          id={`${id}-note`}
          value={note}
          maxLength={280}
          rows={compact ? 3 : 4}
          onChange={(event) => onNoteChange(event.target.value)}
          placeholder="For example: what has changed, when it started, or what may have affected how you feel"
          className="mt-2 w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm leading-6 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
        />
        <span className="mt-1 block text-right text-xs text-slate-500">
          {note.length}/280
        </span>
      </label>
    </div>
  );
}
