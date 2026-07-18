"use client";

import {
  Camera,
  CheckCircle2,
  Circle,
  Mic,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  X,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import styles from "./AppointmentReadinessCheck.module.css";

export type AppointmentReadinessMode = "video" | "phone";

export type AppointmentDeviceStatus =
  | "not-tested"
  | "testing"
  | "passed"
  | "failed";

export type AppointmentDeviceOutcome = Exclude<
  AppointmentDeviceStatus,
  "testing"
>;

export type AppointmentReadinessResult = {
  mode: AppointmentReadinessMode;
  camera: AppointmentDeviceOutcome;
  microphone: AppointmentDeviceOutcome;
  checkedAt: string;
};

export type AppointmentReadinessCheckProps = {
  mode: AppointmentReadinessMode;
  onClose: () => void;
  onResult?: (result: AppointmentReadinessResult) => void;
  onRetry?: () => void;
  className?: string;
};

const DEVICE_STATUS_LABELS: Record<AppointmentDeviceStatus, string> = {
  "not-tested": "Not tested",
  testing: "Testing…",
  passed: "Passed",
  failed: "Needs attention",
};

function stopMediaStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Continue stopping every remaining track if one browser track fails.
    }
  });
}

function describeMediaError(error: unknown, mode: AppointmentReadinessMode) {
  const devices = mode === "video" ? "camera and microphone" : "microphone";
  const name = error instanceof DOMException ? error.name : "";

  switch (name) {
    case "NotAllowedError":
      return `Access to the ${devices} was not allowed. Check this site’s browser permissions, then try again.`;
    case "NotFoundError":
      return `No available ${devices} could be found. Connect the device or choose another contact route.`;
    case "NotReadableError":
    case "AbortError":
      return `The ${devices} could not be opened. Another application may be using the device; close it and try again.`;
    case "OverconstrainedError":
      return `The available ${devices} could not meet this browser’s requirements. Try another device or contact route.`;
    case "SecurityError":
      return `The browser blocked access to the ${devices}. Open this check from the secure appointment page and try again.`;
    default:
      return `The ${devices} check could not be completed. Check the device and browser permissions, then try again.`;
  }
}

function DeviceStatusIcon({ status }: { status: AppointmentDeviceStatus }) {
  if (status === "passed") {
    return <CheckCircle2 size={20} aria-hidden="true" />;
  }
  if (status === "failed") {
    return <TriangleAlert size={20} aria-hidden="true" />;
  }
  if (status === "testing") {
    return <RefreshCw className={styles.spinning} size={20} aria-hidden="true" />;
  }
  return <Circle size={20} aria-hidden="true" />;
}

export function AppointmentReadinessCheck({
  mode,
  onClose,
  onResult,
  onRetry,
  className,
}: AppointmentReadinessCheckProps) {
  const headingId = useId();
  const privacyId = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const attemptRef = useRef(0);
  const [statusMode, setStatusMode] = useState(mode);
  const [storedCameraStatus, setCameraStatus] =
    useState<AppointmentDeviceStatus>("not-tested");
  const [storedMicrophoneStatus, setMicrophoneStatus] =
    useState<AppointmentDeviceStatus>("not-tested");
  const [storedIssue, setIssue] = useState<string | null>(null);
  const [storedAnnouncement, setAnnouncement] = useState(
    "Device check not started.",
  );
  const cameraStatus =
    statusMode === mode ? storedCameraStatus : "not-tested";
  const microphoneStatus =
    statusMode === mode ? storedMicrophoneStatus : "not-tested";
  const issue = statusMode === mode ? storedIssue : null;
  const announcement =
    statusMode === mode
      ? storedAnnouncement
      : mode === "video"
        ? "Camera and microphone have not been tested."
        : "Microphone has not been tested.";

  const releaseMedia = useCallback(() => {
    attemptRef.current += 1;
    const stream = streamRef.current;
    streamRef.current = null;
    stopMediaStream(stream);
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => releaseMedia, [releaseMedia]);

  useEffect(() => {
    releaseMedia();
  }, [mode, releaseMedia]);

  const publishResult = useCallback(
    (
      camera: AppointmentDeviceOutcome,
      microphone: AppointmentDeviceOutcome,
    ) => {
      onResult?.({
        mode,
        camera,
        microphone,
        checkedAt: new Date().toISOString(),
      });
    },
    [mode, onResult],
  );

  const failRequestedDevices = useCallback(
    (message: string) => {
      const camera: AppointmentDeviceOutcome =
        mode === "video" ? "failed" : "not-tested";
      setStatusMode(mode);
      setCameraStatus(camera);
      setMicrophoneStatus("failed");
      setIssue(message);
      setAnnouncement(`Device check needs attention. ${message}`);
      publishResult(camera, "failed");
    },
    [mode, publishResult],
  );

  const runDeviceTest = useCallback(async () => {
    const isRetry =
      microphoneStatus !== "not-tested" || cameraStatus !== "not-tested";
    if (isRetry) onRetry?.();

    releaseMedia();
    const attempt = attemptRef.current;
    setStatusMode(mode);
    setIssue(null);
    setMicrophoneStatus("testing");
    setCameraStatus(mode === "video" ? "testing" : "not-tested");
    setAnnouncement(
      mode === "video"
        ? "Testing camera and microphone. Your browser may ask for permission."
        : "Testing microphone. Your browser may ask for permission.",
    );

    if (!window.isSecureContext) {
      failRequestedDevices(
        "Device access is available only from a secure page. Return to the secure appointment page and try again.",
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      failRequestedDevices(
        "This browser does not support the device check. Try a current browser or choose another contact route.",
      );
      return;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video:
          mode === "video"
            ? {
                facingMode: "user",
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }
            : false,
      });

      if (attempt !== attemptRef.current) {
        stopMediaStream(stream);
        return;
      }

      streamRef.current = stream;
      const audioTrack = stream.getAudioTracks()[0];
      const videoTrack = stream.getVideoTracks()[0];
      const microphone: AppointmentDeviceOutcome =
        audioTrack?.readyState === "live" ? "passed" : "failed";
      let camera: AppointmentDeviceOutcome =
        mode === "video"
          ? videoTrack?.readyState === "live"
            ? "passed"
            : "failed"
          : "not-tested";

      setMicrophoneStatus(microphone);

      if (mode === "video" && camera === "passed") {
        const preview = videoRef.current;
        if (!preview) {
          camera = "failed";
        } else {
          preview.srcObject = stream;
          try {
            await preview.play();
          } catch {
            camera = "failed";
          }
        }
      }

      if (attempt !== attemptRef.current) {
        stopMediaStream(stream);
        return;
      }
      setCameraStatus(camera);

      // Audio input is checked for an available live track, then stopped. No
      // audio is played, recorded or retained while the camera preview remains.
      audioTrack?.stop();

      if (mode === "phone" || camera === "failed") {
        streamRef.current = null;
        stopMediaStream(stream);
        if (videoRef.current) videoRef.current.srcObject = null;
      } else {
        videoTrack?.addEventListener(
          "ended",
          () => {
            if (attempt !== attemptRef.current) return;
            setCameraStatus("failed");
            setIssue(
              "The camera preview ended. Reconnect the camera and test again before the appointment.",
            );
            setAnnouncement(
              "Camera needs attention. The local preview ended unexpectedly.",
            );
            publishResult("failed", microphone);
          },
          { once: true },
        );
      }

      const allPassed =
        microphone === "passed" &&
        (mode === "phone" || camera === "passed");
      if (allPassed) {
        setIssue(null);
        setAnnouncement(
          mode === "video"
            ? "Device check passed. Camera preview and microphone access are available."
            : "Device check passed. Microphone access is available.",
        );
      } else {
        const message =
          mode === "video"
            ? "One or more devices did not become available. Check the camera and microphone, then test again."
            : "The microphone did not become available. Check the device, then test again.";
        setIssue(message);
        setAnnouncement(`Device check needs attention. ${message}`);
      }
      publishResult(camera, microphone);
    } catch (error) {
      if (attempt !== attemptRef.current) {
        stopMediaStream(stream);
        return;
      }
      streamRef.current = null;
      stopMediaStream(stream);
      if (videoRef.current) videoRef.current.srcObject = null;
      failRequestedDevices(describeMediaError(error, mode));
    }
  }, [
    cameraStatus,
    failRequestedDevices,
    microphoneStatus,
    mode,
    onRetry,
    publishResult,
    releaseMedia,
  ]);

  const closeCheck = useCallback(() => {
    releaseMedia();
    onClose();
  }, [onClose, releaseMedia]);

  const testing =
    cameraStatus === "testing" || microphoneStatus === "testing";
  const hasResult =
    microphoneStatus === "passed" ||
    microphoneStatus === "failed" ||
    cameraStatus === "passed" ||
    cameraStatus === "failed";
  const passed =
    microphoneStatus === "passed" &&
    (mode === "phone" || cameraStatus === "passed");
  const rootClassName = [styles.panel, className].filter(Boolean).join(" ");

  return (
    <section
      className={rootClassName}
      aria-labelledby={headingId}
      aria-describedby={privacyId}
    >
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>Appointment readiness</span>
          <h2 id={headingId}>
            {mode === "video"
              ? "Check your camera and microphone"
              : "Check your microphone"}
          </h2>
          <p>
            This checks this device only. It does not start, join or change a
            real appointment.
          </p>
        </div>
        <button
          type="button"
          className={styles.closeButton}
          onClick={closeCheck}
          aria-label="Close appointment device check"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </header>

      <div className={styles.privacyNote} id={privacyId}>
        <ShieldCheck size={19} aria-hidden="true" />
        <p>
          <strong>No recording or upload.</strong> The preview stays on this
          device. No sound, image or device result is saved.
        </p>
      </div>

      <div className={styles.deviceGrid}>
        {mode === "video" && (
          <article className={styles.deviceCard} data-status={cameraStatus}>
            <div className={styles.deviceIcon} aria-hidden="true">
              <Camera size={21} />
            </div>
            <div>
              <span>Camera</span>
              <small>
                {cameraStatus === "passed"
                  ? "Local preview started"
                  : cameraStatus === "failed"
                    ? "Preview unavailable"
                    : cameraStatus === "testing"
                      ? "Starting local preview"
                      : "Permission not requested"}
              </small>
            </div>
            <span className={styles.deviceState}>
              <DeviceStatusIcon status={cameraStatus} />
              {DEVICE_STATUS_LABELS[cameraStatus]}
            </span>
          </article>
        )}

        <article className={styles.deviceCard} data-status={microphoneStatus}>
          <div className={styles.deviceIcon} aria-hidden="true">
            <Mic size={21} />
          </div>
          <div>
            <span>Microphone</span>
            <small>
              {microphoneStatus === "passed"
                ? "Audio input became available"
                : microphoneStatus === "failed"
                  ? "Audio input unavailable"
                  : microphoneStatus === "testing"
                    ? "Checking audio input"
                    : "Permission not requested"}
            </small>
          </div>
          <span className={styles.deviceState}>
            <DeviceStatusIcon status={microphoneStatus} />
            {DEVICE_STATUS_LABELS[microphoneStatus]}
          </span>
        </article>
      </div>

      {mode === "video" && (
        <div className={styles.preview} data-active={cameraStatus === "passed"}>
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            aria-label="Local camera preview for the appointment device check"
          />
          {cameraStatus !== "passed" && (
            <div className={styles.previewPlaceholder} aria-hidden="true">
              <Camera size={26} />
              <span>
                {cameraStatus === "testing"
                  ? "Starting preview…"
                  : "Your local preview will appear here"}
              </span>
            </div>
          )}
        </div>
      )}

      {issue && (
        <div className={styles.issue} role="alert">
          <TriangleAlert size={19} aria-hidden="true" />
          <p>{issue}</p>
        </div>
      )}

      <p
        className={styles.screenReaderOnly}
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {announcement}
      </p>

      <div className={styles.actions}>
        <button
          type="button"
          className="button button--primary"
          onClick={() => void runDeviceTest()}
          disabled={testing}
        >
          {hasResult && !testing ? (
            <RefreshCw size={17} aria-hidden="true" />
          ) : mode === "video" ? (
            <Camera size={17} aria-hidden="true" />
          ) : (
            <Mic size={17} aria-hidden="true" />
          )}
          {testing
            ? "Testing devices…"
            : hasResult
              ? "Test again"
              : mode === "video"
                ? "Test camera and microphone"
                : "Test microphone"}
        </button>
        <button
          type="button"
          className="button button--secondary"
          onClick={closeCheck}
        >
          {passed ? "Done" : "Close device check"}
        </button>
      </div>
    </section>
  );
}

export default AppointmentReadinessCheck;
