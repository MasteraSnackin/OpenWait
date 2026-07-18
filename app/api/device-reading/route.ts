const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_BODY_BYTES = 7 * 1024 * 1024;
const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const OPENAI_TIMEOUT_MS = 20_000;
const MIN_ACCEPTED_CONFIDENCE = 0.75;

type MeasurementType = "bp" | "weight" | "glucose" | "unknown";
type GlucoseUnit = "mg/dL" | "mmol/L" | null;

type DeviceValues = {
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  weightKg: number | null;
  glucose: number | null;
  glucoseUnit: GlucoseUnit;
};

type DeviceReading = {
  measurementType: MeasurementType;
  values: DeviceValues;
  confidence: number;
  needsConfirmation: true;
  warning: string;
  mode: "ai" | "demo";
};

type DeviceReadingInput = {
  image: string;
};

type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

const EMPTY_VALUES: DeviceValues = {
  systolic: null,
  diastolic: null,
  pulse: null,
  weightKg: null,
  glucose: null,
  glucoseUnit: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonResponse(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function readJsonRequest(
  request: Request,
): Promise<ValidationResult<unknown> & { status?: number }> {
  const mediaType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();

  if (mediaType !== "application/json") {
    return {
      ok: false,
      error: "Content-Type must be application/json.",
      status: 415,
    };
  }

  const declaredLength = request.headers.get("content-length");
  if (declaredLength) {
    const bytes = Number(declaredLength);
    if (!Number.isFinite(bytes) || bytes < 0) {
      return { ok: false, error: "Invalid Content-Length header.", status: 400 };
    }
    if (bytes > MAX_BODY_BYTES) {
      return { ok: false, error: "Request body is too large.", status: 413 };
    }
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await request.arrayBuffer();
  } catch {
    return { ok: false, error: "Unable to read request body.", status: 400 };
  }

  if (buffer.byteLength > MAX_BODY_BYTES) {
    return { ok: false, error: "Request body is too large.", status: 413 };
  }

  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: "Request body must be valid JSON.", status: 400 };
  }
}

function validateInput(value: unknown): ValidationResult<DeviceReadingInput> {
  if (!isRecord(value)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  if (typeof value.image !== "string") {
    return { ok: false, error: "image must be a base64 image data URL." };
  }

  const match =
    /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(
      value.image,
    );
  if (!match) {
    return {
      ok: false,
      error:
        "image must be a base64 data URL with MIME type image/jpeg, image/png or image/webp.",
    };
  }

  const base64 = match[2];
  if (base64.length % 4 !== 0) {
    return { ok: false, error: "image contains invalid base64 data." };
  }

  let signature: number[];
  try {
    signature = Array.from(
      atob(base64.slice(0, Math.min(base64.length, 24))),
      (character) => character.charCodeAt(0),
    );
  } catch {
    return { ok: false, error: "image contains invalid base64 data." };
  }

  const declaredType = match[1].toLowerCase();
  const isJpeg =
    signature.length >= 3 &&
    signature[0] === 0xff &&
    signature[1] === 0xd8 &&
    signature[2] === 0xff;
  const isPng =
    signature.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
      (byte, index) => signature[index] === byte,
    );
  const isWebp =
    signature.length >= 12 &&
    String.fromCharCode(...signature.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...signature.slice(8, 12)) === "WEBP";
  const signatureMatches =
    (declaredType === "jpeg" && isJpeg) ||
    (declaredType === "png" && isPng) ||
    (declaredType === "webp" && isWebp);
  if (!signatureMatches) {
    return {
      ok: false,
      error: "The image data does not match its declared MIME type.",
    };
  }

  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const decodedBytes = (base64.length * 3) / 4 - padding;
  if (decodedBytes <= 0) {
    return { ok: false, error: "image must not be empty." };
  }
  if (decodedBytes > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: `Decoded image must not exceed ${MAX_IMAGE_BYTES / (1024 * 1024)} MB.`,
    };
  }

  return { ok: true, value: { image: value.image } };
}

function demoFallback(): DeviceReading {
  return {
    measurementType: "unknown",
    values: { ...EMPTY_VALUES },
    confidence: 0,
    needsConfirmation: true,
    warning:
      "Demo mode: no device values were transcribed. Enter the reading manually and confirm every value against the device display.",
    mode: "demo",
  };
}

const DEVICE_READING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    measurementType: {
      type: "string",
      enum: ["bp", "weight", "glucose", "unknown"],
    },
    values: {
      type: "object",
      additionalProperties: false,
      properties: {
        systolic: { type: ["number", "null"] },
        diastolic: { type: ["number", "null"] },
        pulse: { type: ["number", "null"] },
        weightKg: { type: ["number", "null"] },
        glucose: { type: ["number", "null"] },
        glucoseUnit: {
          type: ["string", "null"],
          enum: ["mg/dL", "mmol/L", null],
        },
      },
      required: [
        "systolic",
        "diastolic",
        "pulse",
        "weightKg",
        "glucose",
        "glucoseUnit",
      ],
    },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    needsConfirmation: { type: "boolean", enum: [true] },
    warning: { type: "string" },
    mode: { type: "string", enum: ["ai"] },
  },
  required: [
    "measurementType",
    "values",
    "confidence",
    "needsConfirmation",
    "warning",
    "mode",
  ],
} as const;

function extractOutputText(value: unknown): string | null {
  if (!isRecord(value)) return null;
  if (typeof value.output_text === "string") return value.output_text;
  if (!Array.isArray(value.output)) return null;

  for (const item of value.output) {
    if (!isRecord(item) || !Array.isArray(item.content)) continue;
    for (const part of item.content) {
      if (
        isRecord(part) &&
        part.type === "output_text" &&
        typeof part.text === "string"
      ) {
        return part.text;
      }
    }
  }
  return null;
}

function readNullableNumber(
  value: unknown,
  minimum: number,
  maximum: number,
): number | null | undefined {
  if (value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum
  ) {
    return undefined;
  }
  return value;
}

function validateDeviceReading(value: unknown): DeviceReading | null {
  if (!isRecord(value) || !isRecord(value.values)) return null;
  const measurementType = value.measurementType;
  if (
    measurementType !== "bp" &&
    measurementType !== "weight" &&
    measurementType !== "glucose" &&
    measurementType !== "unknown"
  ) {
    return null;
  }

  const systolic = readNullableNumber(value.values.systolic, 0, 999);
  const diastolic = readNullableNumber(value.values.diastolic, 0, 999);
  const pulse = readNullableNumber(value.values.pulse, 0, 999);
  const weightKg = readNullableNumber(value.values.weightKg, 0, 1_000);
  const glucose = readNullableNumber(value.values.glucose, 0, 5_000);
  const glucoseUnit = value.values.glucoseUnit;
  if (
    systolic === undefined ||
    diastolic === undefined ||
    pulse === undefined ||
    weightKg === undefined ||
    glucose === undefined ||
    (glucoseUnit !== null &&
      glucoseUnit !== "mg/dL" &&
      glucoseUnit !== "mmol/L") ||
    typeof value.confidence !== "number" ||
    !Number.isFinite(value.confidence) ||
    value.confidence < 0 ||
    value.confidence > 1 ||
    value.needsConfirmation !== true ||
    typeof value.warning !== "string" ||
    !value.warning.trim() ||
    value.warning.length > 500 ||
    value.mode !== "ai"
  ) {
    return null;
  }

  let values: DeviceValues;
  if (measurementType === "bp") {
    values = {
      systolic,
      diastolic,
      pulse,
      weightKg: null,
      glucose: null,
      glucoseUnit: null,
    };
  } else if (measurementType === "weight") {
    values = {
      ...EMPTY_VALUES,
      weightKg,
    };
  } else if (measurementType === "glucose") {
    if (glucose !== null && glucoseUnit === null) {
      return {
        measurementType: "unknown",
        values: { ...EMPTY_VALUES },
        confidence: value.confidence,
        needsConfirmation: true,
        warning:
          "The glucose unit was missing or ambiguous, so no glucose value was returned. Enter the value and unit manually and confirm both against the device display.",
        mode: "ai",
      };
    }
    values = {
      ...EMPTY_VALUES,
      glucose,
      glucoseUnit: glucose === null ? null : glucoseUnit,
    };
  } else {
    values = { ...EMPTY_VALUES };
  }

  if (value.confidence < MIN_ACCEPTED_CONFIDENCE) {
    return {
      measurementType,
      values: { ...EMPTY_VALUES },
      confidence: value.confidence,
      needsConfirmation: true,
      warning:
        "Image quality was too low to return any digits safely. Retake the image or enter the reading manually, then confirm it against the device display.",
      mode: "ai",
    };
  }

  const warning = /\bconfirm\b/i.test(value.warning)
    ? value.warning.trim()
    : `${value.warning.trim()} Confirm every value against the device display.`;

  return {
    measurementType,
    values,
    confidence: value.confidence,
    needsConfirmation: true,
    warning: warning.slice(0, 500),
    mode: "ai",
  };
}

async function transcribeDevice(
  input: DeviceReadingInput,
  apiKey: string,
): Promise<DeviceReading | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OPENAI_TIMEOUT_MS);

  try {
    const response = await fetch(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL?.trim() || "gpt-5.6",
        store: false,
        max_output_tokens: 500,
        instructions:
          "Act only as a conservative display transcription tool for a home blood-pressure monitor, scale or glucose meter. Read digits and an explicit unit directly from the device screen; never infer hidden or unclear digits, convert units, interpret whether a reading is healthy, diagnose, prescribe or recommend an action. Populate only fields for the single identified device. For weight, populate weightKg only when kg is explicitly visible; otherwise return unknown with null values. For glucose, populate glucose only when either mg/dL or mmol/L is explicitly visible and set glucoseUnit to that exact unit; otherwise return unknown with glucose null. Use unknown and null values whenever the screen is unsupported, obscured, blurred, glared or ambiguous. needsConfirmation must always be true, warning must explain uncertainty and require confirmation against the physical display, and mode must be ai.",
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: "Transcribe only the clearly visible measurement from this device display.",
              },
              {
                type: "input_image",
                image_url: input.image,
                detail: "high",
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "device_display_transcription",
            strict: true,
            schema: DEVICE_READING_SCHEMA,
          },
        },
      }),
    });

    if (!response.ok) return null;
    const responseBody = (await response.json()) as unknown;
    const outputText = extractOutputText(responseBody);
    if (!outputText) return null;
    return validateDeviceReading(JSON.parse(outputText) as unknown);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  const parsed = await readJsonRequest(request);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, parsed.status ?? 400);
  }

  const validated = validateInput(parsed.value);
  if (!validated.ok) {
    return jsonResponse({ error: validated.error }, 400);
  }

  const fallback = demoFallback();
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return jsonResponse(fallback);

  const reading = await transcribeDevice(validated.value, apiKey);
  return jsonResponse(reading ?? fallback);
}
