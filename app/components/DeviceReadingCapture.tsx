"use client";

import {
  Camera,
  Check,
  ImageUp,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  X,
} from "lucide-react";
import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";

type MeasurementType = "bp" | "weight" | "glucose" | "unknown";
type GlucoseUnit = "mg/dL" | "mmol/L" | null;

export type ConfirmedDeviceReading = {
  measurementType: MeasurementType;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  weightKg: number | null;
  glucose: number | null;
  glucoseUnit: GlucoseUnit;
  confidence: number;
  source: "device_reading_via_ocr" | "manual_entry" | "synthetic_demo";
  mode: "ai" | "demo";
};

type DeviceReadingResponse = {
  measurementType: MeasurementType;
  values: {
    systolic: number | null;
    diastolic: number | null;
    pulse: number | null;
    weightKg: number | null;
    glucose: number | null;
    glucoseUnit: GlucoseUnit;
  };
  confidence: number;
  needsConfirmation: boolean;
  warning: string;
  mode: "ai" | "demo";
};

type DeviceReadingCaptureProps = {
  onConfirmed: (reading: ConfirmedDeviceReading) => void;
  onClose: () => void;
};

type EditableValues = {
  systolic: string;
  diastolic: string;
  pulse: string;
  weightKg: string;
  glucose: string;
  glucoseUnit: Exclude<GlucoseUnit, null> | "";
};

const EMPTY_VALUES: EditableValues = {
  systolic: "",
  diastolic: "",
  pulse: "",
  weightKg: "",
  glucose: "",
  glucoseUnit: "",
};

const EMPTY_READING: DeviceReadingResponse = {
  measurementType: "unknown",
  values: {
    systolic: null,
    diastolic: null,
    pulse: null,
    weightKg: null,
    glucose: null,
    glucoseUnit: null,
  },
  confidence: 0,
  needsConfirmation: true,
  warning: "Confirm every value against the original device before saving.",
  mode: "demo",
};

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

function nullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isDeviceReadingResponse(value: unknown): value is DeviceReadingResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<DeviceReadingResponse>;
  const values = candidate.values as DeviceReadingResponse["values"] | undefined;
  return Boolean(
    ["bp", "weight", "glucose", "unknown"].includes(
      candidate.measurementType ?? "",
    ) &&
      values &&
      ["ai", "demo"].includes(candidate.mode ?? "") &&
      typeof candidate.confidence === "number" &&
      Number.isFinite(candidate.confidence) &&
      typeof candidate.warning === "string" &&
      typeof candidate.needsConfirmation === "boolean" &&
      [null, "mg/dL", "mmol/L"].includes(values.glucoseUnit),
  );
}

function valuesFromReading(reading: DeviceReadingResponse): EditableValues {
  return {
    systolic: nullableNumber(reading.values.systolic)?.toString() ?? "",
    diastolic: nullableNumber(reading.values.diastolic)?.toString() ?? "",
    pulse: nullableNumber(reading.values.pulse)?.toString() ?? "",
    weightKg: nullableNumber(reading.values.weightKg)?.toString() ?? "",
    glucose: nullableNumber(reading.values.glucose)?.toString() ?? "",
    glucoseUnit: reading.values.glucoseUnit ?? "",
  };
}

function parsePositive(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function validateReading(type: MeasurementType, values: EditableValues) {
  if (type === "unknown") return "Choose the type of reading before saving.";

  if (type === "bp") {
    const systolic = parsePositive(values.systolic);
    const diastolic = parsePositive(values.diastolic);
    const pulse = values.pulse.trim() ? parsePositive(values.pulse) : null;
    if (!systolic || !diastolic)
      return "Enter both blood-pressure values from the monitor.";
    if (systolic <= diastolic)
      return "Check the display: systolic must be higher than diastolic.";
    if (values.pulse.trim() && !pulse)
      return "Pulse must be a positive number, or left blank.";
  }

  if (type === "weight" && !parsePositive(values.weightKg))
    return "Enter a positive weight in kilograms.";

  if (type === "glucose") {
    if (!parsePositive(values.glucose))
      return "Enter a positive glucose value.";
    if (!values.glucoseUnit)
      return "Choose the glucose unit shown on the monitor.";
  }

  return null;
}

async function resizeImage(file: File) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("image unavailable"));
      image.src = objectUrl;
    });

    const maximumSide = 1280;
    const scale = Math.min(1, maximumSide / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("image processing unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function DeviceReadingCapture({
  onConfirmed,
  onClose,
}: DeviceReadingCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const operationRef = useRef(0);
  const mountedRef = useRef(true);
  const [stage, setStage] = useState<
    "intro" | "camera" | "analysing" | "review"
  >("intro");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reading, setReading] = useState<DeviceReadingResponse>(EMPTY_READING);
  const [measurementType, setMeasurementType] =
    useState<MeasurementType>("unknown");
  const [confirmed, setConfirmed] = useState(false);
  const [wasEdited, setWasEdited] = useState(false);
  const [captureKind, setCaptureKind] = useState<"photo" | "demo">("photo");
  const [formError, setFormError] = useState<string | null>(null);
  const [editableValues, setEditableValues] =
    useState<EditableValues>(EMPTY_VALUES);

  const closeCamera = useCallback(() => {
    stopStream(streamRef.current);
    streamRef.current = null;
    setCameraReady(false);
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const cancelPending = useCallback(() => {
    operationRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationRef.current += 1;
      abortRef.current?.abort();
      stopStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (stage !== "camera" || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    const ready = () => setCameraReady(video.videoWidth > 0);
    video.addEventListener("canplay", ready);
    void video.play().catch(() => {
      setCameraError(
        "The camera opened but video playback was blocked. Try again or upload a photo.",
      );
    });
    return () => video.removeEventListener("canplay", ready);
  }, [stage]);

  const handleClose = () => {
    cancelPending();
    closeCamera();
    onClose();
  };

  const startCamera = async () => {
    cancelPending();
    const operation = operationRef.current;
    setCameraError(null);
    setCameraReady(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access is unavailable in this browser. Use an existing photo or the demo reading.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (!mountedRef.current || operation !== operationRef.current) {
        stopStream(stream);
        return;
      }
      streamRef.current = stream;
      setStage("camera");
    } catch {
      if (mountedRef.current && operation === operationRef.current) {
        setCameraError(
          "Camera permission was not granted or the camera is busy. Use a photo instead.",
        );
      }
    }
  };

  const analyseImage = async (image: string) => {
    cancelPending();
    const operation = operationRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    closeCamera();
    setCaptureKind("photo");
    setPreview(image);
    setStage("analysing");
    setCameraError(null);
    setConfirmed(false);
    setWasEdited(false);
    setFormError(null);

    try {
      const response = await fetch("/api/device-reading", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("reading failed");
      const result: unknown = await response.json();
      if (!isDeviceReadingResponse(result)) throw new Error("invalid reading");
      if (!mountedRef.current || operation !== operationRef.current) return;
      setReading(result);
      setMeasurementType(result.measurementType);
      setEditableValues(valuesFromReading(result));
      setStage("review");
    } catch {
      if (
        controller.signal.aborted ||
        !mountedRef.current ||
        operation !== operationRef.current
      )
        return;
      setCameraError(
        "The display could not be read reliably. Choose the reading type and enter the values manually, or try a clearer image.",
      );
      setReading(EMPTY_READING);
      setMeasurementType("unknown");
      setEditableValues(EMPTY_VALUES);
      setStage("review");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!cameraReady || !video || !canvas || video.videoWidth === 0) return;

    const maxWidth = 960;
    const ratio = Math.min(1, maxWidth / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * ratio);
    canvas.height = Math.round(video.videoHeight * ratio);
    canvas
      .getContext("2d")
      ?.drawImage(video, 0, 0, canvas.width, canvas.height);
    void analyseImage(canvas.toDataURL("image/jpeg", 0.82));
  };

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type) || file.size > 8 * 1024 * 1024) {
      setCameraError("Choose a JPG, PNG or WebP image smaller than 8 MB.");
      return;
    }

    cancelPending();
    const operation = operationRef.current;
    setCameraError(null);
    try {
      const image = await resizeImage(file);
      if (mountedRef.current && operation === operationRef.current) {
        await analyseImage(image);
      }
    } catch {
      if (mountedRef.current && operation === operationRef.current) {
        setCameraError("This image could not be opened. Try a different photo.");
      }
    }
  };

  const useDemoReading = () => {
    cancelPending();
    closeCamera();
    const demo: DeviceReadingResponse = {
      measurementType: "bp",
      values: {
        systolic: 118,
        diastolic: 76,
        pulse: 72,
        weightKg: null,
        glucose: null,
        glucoseUnit: null,
      },
      confidence: 0,
      needsConfirmation: true,
      warning:
        "Synthetic demonstration values. They did not come from a camera or physical monitor.",
      mode: "demo",
    };
    setCaptureKind("demo");
    setPreview(null);
    setReading(demo);
    setMeasurementType("bp");
    setEditableValues(valuesFromReading(demo));
    setConfirmed(false);
    setWasEdited(false);
    setFormError(null);
    setStage("review");
  };

  const changeValue = (key: keyof EditableValues, value: string) => {
    setEditableValues((current) => ({ ...current, [key]: value }));
    setConfirmed(false);
    setWasEdited(true);
    setFormError(null);
  };

  const changeMeasurementType = (type: MeasurementType) => {
    setMeasurementType(type);
    setConfirmed(false);
    setWasEdited(true);
    setFormError(null);
  };

  const saveReading = () => {
    const validationMessage = validateReading(measurementType, editableValues);
    if (validationMessage) {
      setFormError(validationMessage);
      return;
    }
    if (!confirmed) return;

    const source: ConfirmedDeviceReading["source"] =
      captureKind === "demo"
        ? "synthetic_demo"
        : reading.mode === "ai" && !wasEdited
          ? "device_reading_via_ocr"
          : "manual_entry";

    onConfirmed({
      measurementType,
      systolic:
        measurementType === "bp" ? parsePositive(editableValues.systolic) : null,
      diastolic:
        measurementType === "bp" ? parsePositive(editableValues.diastolic) : null,
      pulse:
        measurementType === "bp" ? parsePositive(editableValues.pulse) : null,
      weightKg:
        measurementType === "weight"
          ? parsePositive(editableValues.weightKg)
          : null,
      glucose:
        measurementType === "glucose"
          ? parsePositive(editableValues.glucose)
          : null,
      glucoseUnit:
        measurementType === "glucose" && editableValues.glucoseUnit
          ? editableValues.glucoseUnit
          : null,
      confidence: source === "device_reading_via_ocr" ? reading.confidence : 0,
      source,
      mode: captureKind === "demo" ? "demo" : reading.mode,
    });
  };

  const validationMessage = validateReading(measurementType, editableValues);
  const transcriptionLabel =
    captureKind === "demo"
      ? "Synthetic demo"
      : reading.mode === "ai"
        ? "AI transcription"
        : "Manual confirmation";

  return (
    <section className="capture-panel" aria-labelledby="device-reading-title">
      <div className="capture-panel__header">
        <div>
          <span className="eyebrow">Verified device capture</span>
          <h2 id="device-reading-title">Add a monitor reading</h2>
        </div>
        <button className="icon-button" onClick={handleClose} aria-label="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {stage === "intro" && (
        <div className="capture-intro">
          <div className="capture-illustration" aria-hidden="true">
            <ScanLine size={42} />
            <span>118</span>
            <small>76</small>
          </div>
          <div>
            <h3>Point the camera at a validated home monitor</h3>
            <p>
              OpenWait transcribes the display. It does not measure blood pressure,
              glucose or weight itself. The image is not added to the case record;
              only values you confirm are saved in this prototype session.
            </p>
            <div className="capture-actions">
              <button className="button button--primary" onClick={startCamera}>
                <Camera size={17} aria-hidden="true" />
                Open camera
              </button>
              <label className="button button--secondary">
                <ImageUp size={17} aria-hidden="true" />
                Use a photo
                <input
                  className="visually-hidden"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={handleUpload}
                />
              </label>
              <button className="text-button" onClick={useDemoReading}>
                Use synthetic demo
              </button>
            </div>
          </div>
        </div>
      )}

      {stage === "camera" && (
        <div className="camera-stage">
          <div className="device-viewfinder">
            <video ref={videoRef} muted playsInline />
            <div className="device-viewfinder__frame" aria-hidden="true">
              <span>Fit the full display and unit inside the frame</span>
            </div>
          </div>
          <div className="camera-stage__actions">
            <button
              className="button button--primary"
              onClick={captureFrame}
              disabled={!cameraReady}
            >
              <Camera size={17} aria-hidden="true" />
              {cameraReady ? "Capture display" : "Preparing camera…"}
            </button>
            <button
              className="button button--secondary"
              onClick={() => {
                cancelPending();
                closeCamera();
                setStage("intro");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {stage === "analysing" && (
        <div className="capture-loading" role="status">
          <RefreshCw className="spin" size={28} aria-hidden="true" />
          <h3>Reading the display</h3>
          <p>Checking image quality, values and visible units.</p>
        </div>
      )}

      {stage === "review" && (
        <div className="reading-review">
          <div className="reading-review__media">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Captured home monitor display" />
            ) : (
              <div className="demo-reading-card">
                <span>DEMO MONITOR</span>
                <strong>118</strong>
                <small>76</small>
                <em>Pulse 72</em>
              </div>
            )}
            <span className={`mode-pill mode-pill--${reading.mode}`}>
              {transcriptionLabel}
            </span>
          </div>

          <div className="reading-review__form">
            <div className="reading-review__title">
              <div>
                <span className="eyebrow">Review required</span>
                <h3>Do these values match the monitor?</h3>
              </div>
              {reading.mode === "ai" && captureKind !== "demo" && (
                <span className="confidence-chip">
                  {Math.round(reading.confidence * 100)}% capture confidence
                </span>
              )}
            </div>

            <div className="measurement-type-field">
              <label htmlFor="measurement-type">Reading type</label>
              <select
                id="measurement-type"
                value={measurementType}
                onChange={(event) =>
                  changeMeasurementType(event.target.value as MeasurementType)
                }
              >
                <option value="unknown">Choose a reading type</option>
                <option value="bp">Blood pressure</option>
                <option value="weight">Weight</option>
                <option value="glucose">Blood glucose</option>
              </select>
            </div>

            <div className="reading-fields">
              {measurementType === "bp" && (
                <>
                  <ReadingField
                    label="Systolic"
                    unit="mmHg"
                    value={editableValues.systolic}
                    onChange={(value) => changeValue("systolic", value)}
                  />
                  <ReadingField
                    label="Diastolic"
                    unit="mmHg"
                    value={editableValues.diastolic}
                    onChange={(value) => changeValue("diastolic", value)}
                  />
                  <ReadingField
                    label="Pulse"
                    unit="bpm"
                    value={editableValues.pulse}
                    onChange={(value) => changeValue("pulse", value)}
                  />
                </>
              )}
              {measurementType === "weight" && (
                <ReadingField
                  label="Weight"
                  unit="kg"
                  value={editableValues.weightKg}
                  onChange={(value) => changeValue("weightKg", value)}
                />
              )}
              {measurementType === "glucose" && (
                <>
                  <ReadingField
                    label="Glucose"
                    unit={editableValues.glucoseUnit || "unit"}
                    value={editableValues.glucose}
                    onChange={(value) => changeValue("glucose", value)}
                    decimal
                  />
                  <label className="glucose-unit-field">
                    <span>Unit shown</span>
                    <select
                      value={editableValues.glucoseUnit}
                      onChange={(event) =>
                        changeValue("glucoseUnit", event.target.value)
                      }
                    >
                      <option value="">Choose unit</option>
                      <option value="mg/dL">mg/dL</option>
                      <option value="mmol/L">mmol/L</option>
                    </select>
                  </label>
                </>
              )}
            </div>

            <p className="reading-warning">
              <ShieldCheck size={16} aria-hidden="true" />
              {reading.warning}
            </p>

            {(formError || validationMessage) && (
              <p className="field-error" role="alert">
                {formError ?? validationMessage}
              </p>
            )}

            <label className="confirmation-check">
              <input
                type="checkbox"
                checked={confirmed}
                disabled={Boolean(validationMessage)}
                onChange={(event) => {
                  setConfirmed(event.target.checked);
                  setFormError(null);
                }}
              />
              <span>
                I have checked the type, values and units against the physical
                monitor.
              </span>
            </label>

            <div className="capture-actions">
              <button
                className="button button--primary"
                disabled={!confirmed || Boolean(validationMessage)}
                onClick={saveReading}
              >
                <Check size={17} aria-hidden="true" />
                Save confirmed reading
              </button>
              <button
                className="button button--secondary"
                onClick={() => {
                  cancelPending();
                  setConfirmed(false);
                  setPreview(null);
                  setStage("intro");
                }}
              >
                Retake
              </button>
            </div>
          </div>
        </div>
      )}

      {cameraError && (
        <p className="inline-alert inline-alert--warning" role="alert">
          {cameraError}
        </p>
      )}

      <canvas ref={canvasRef} className="visually-hidden" aria-hidden="true" />
    </section>
  );
}

function ReadingField({
  label,
  unit,
  value,
  onChange,
  decimal = false,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  decimal?: boolean;
}) {
  return (
    <label>
      <span>{label}</span>
      <div>
        <input
          inputMode={decimal ? "decimal" : "numeric"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={label}
        />
        <small>{unit}</small>
      </div>
    </label>
  );
}
