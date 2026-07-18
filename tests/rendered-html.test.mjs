import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

delete process.env.OPENAI_API_KEY;

let workerPromise;

const nextSignalSource = readFileSync(
  new URL("../app/components/NextSignalApp.tsx", import.meta.url),
  "utf8",
);
const faceCheckInSource = readFileSync(
  new URL("../app/components/FaceCheckIn.tsx", import.meta.url),
  "utf8",
);
const functionalCameraSource = readFileSync(
  new URL("../app/components/FunctionalCameraCheck.tsx", import.meta.url),
  "utf8",
);
const globalCssSource = readFileSync(
  new URL("../app/globals.css", import.meta.url),
  "utf8",
);

function extractArrowFunctionBody(source, declaration) {
  const declarationIndex = source.indexOf(declaration);
  assert.notEqual(declarationIndex, -1, `Missing ${declaration}`);

  const arrowIndex = source.indexOf("=>", declarationIndex);
  const openingBraceIndex = source.indexOf("{", arrowIndex);
  assert.notEqual(arrowIndex, -1, `Missing arrow for ${declaration}`);
  assert.notEqual(
    openingBraceIndex,
    -1,
    `Missing function body for ${declaration}`,
  );

  let depth = 0;
  for (let index = openingBraceIndex; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    if (source[index] !== "}") continue;
    depth -= 1;
    if (depth === 0) return source.slice(openingBraceIndex + 1, index);
  }

  assert.fail(`Unterminated function body for ${declaration}`);
}

function extractNamedHandlerBody(source, name) {
  const sourceFile = ts.createSourceFile(
    "NextSignalApp.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  let body;

  function visit(node) {
    if (
      ts.isFunctionDeclaration(node) &&
      node.name?.text === name &&
      node.body
    ) {
      body = node.body.getText(sourceFile);
      return;
    }

    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === name &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) ||
        ts.isFunctionExpression(node.initializer)) &&
      ts.isBlock(node.initializer.body)
    ) {
      body = node.initializer.body.getText(sourceFile);
      return;
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  assert.ok(body, `Missing waiting-room handler ${name}`);
  return body;
}

function extractFunctionDeclaration(source, name) {
  const declaration = `function ${name}`;
  const declarationIndex = source.indexOf(declaration);
  assert.notEqual(declarationIndex, -1, `Missing ${declaration}`);

  const openingBraceIndex = source.indexOf("{", declarationIndex);
  assert.notEqual(
    openingBraceIndex,
    -1,
    `Missing function body for ${declaration}`,
  );

  let depth = 0;
  for (let index = openingBraceIndex; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    if (source[index] !== "}") continue;
    depth -= 1;
    if (depth === 0) return source.slice(declarationIndex, index + 1);
  }

  assert.fail(`Unterminated function body for ${declaration}`);
}

function extractNumericConstant(source, name) {
  const match = source.match(
    new RegExp(`const\\s+${name}\\s*=\\s*[0-9.]+\\s*;`),
  );
  assert.ok(match, `Missing ${name}`);
  return match[0];
}

async function loadChairStandDemoModel() {
  const constants = [
    "STABLE_POSE_MS",
    "DEMO_TRANSITION_PROGRESS",
    "DEMO_PARTIAL_PEAK_PROGRESS",
    "DEMO_TRANSITION_HOLD_SECONDS",
  ].map((name) => extractNumericConstant(functionalCameraSource, name));
  const functions = [
    "clamp",
    "distance",
    "angleAt",
    "visibility",
    "sideIndices",
    "classifyPose",
    "createRepMachine",
    "updateRepMachine",
    "ease",
    "interpolateLandmarks",
    "demoPose",
  ].map((name) => extractFunctionDeclaration(functionalCameraSource, name));
  const testAdapter = `
    export function simulateDemoAssessment(frameStepMs) {
      if (!Number.isFinite(frameStepMs) || frameStepMs <= 0) {
        throw new Error("frameStepMs must be a positive finite number");
      }

      const machine = createRepMachine();
      let activeMs = 0;
      while (true) {
        const sample = classifyPose(demoPose(activeMs / 1000));
        if (!sample) throw new Error("Synthetic pose could not be classified");
        updateRepMachine(machine, sample, activeMs);
        if (activeMs >= 30000) break;
        activeMs += frameStepMs;
      }

      if (machine.phase === "rising" && machine.movementStartedAt !== null) {
        machine.partialRepetitions += 1;
      }

      return {
        validRepetitions: machine.validRepetitions,
        partialRepetitions: machine.partialRepetitions,
        finalPhase: machine.phase,
      };
    }
  `;
  const output = ts.transpileModule(
    [...constants, ...functions, testAdapter].join("\n\n"),
    {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;

  return import(
    `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`
  );
}

async function getWorker() {
  workerPromise ??= import(
    new URL(
      `../dist/server/index.js?test=${process.pid}-${Date.now()}`,
      import.meta.url,
    ).href
  ).then((module) => module.default);
  return workerPromise;
}

async function request(path = "/", init = {}) {
  const worker = await getWorker();
  return worker.fetch(
    new Request(`http://localhost${path}`, init),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

function clinicalSummaryPayload(overrides = {}) {
  return {
    chairStand: {
      validRepetitions: 14,
      baselineRepetitions: 14,
      durationSeconds: 30,
      medianStandTimeSeconds: 1.5,
      paceChangePercent: 0,
      partialRepetitions: 0,
      usedHands: false,
      captureConfidence: 0.95,
      ...overrides.chairStand,
    },
    patientContext: {
      treatmentWeek: 7,
      weightChangeKg: -6.1,
      symptoms: [],
      ...overrides.patientContext,
    },
  };
}

function openAiDraft(overrides = {}) {
  return {
    headline: "Model-authored evidence summary",
    uncertainty: "The observation requires human review.",
    ...overrides,
  };
}

async function withMockedOpenAi(mockHandler, callback) {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-only-api-key";
  globalThis.fetch = async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    if (url === "https://api.openai.com/v1/responses") {
      return mockHandler(init ?? {});
    }
    return originalFetch(input, init);
  };

  try {
    return await callback();
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
  }
}

test("server-renders the OpenWait prototype and its safety disclosures", async () => {
  const response = await request();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>OpenWait\b[^<]*<\/title>/i);
  assert.match(html, /Active waiting room/i);
  assert.match(
    html,
    /Your appointment is ready for check-in\./i,
  );
  assert.match(html, /Maya’s continuity team/i);
  assert.match(html, /Something has changed/i);
  assert.match(html, /Preview response window/i);
  assert.match(html, /Unconfirmed preview/i);
  assert.match(html, /Video appointment/i);
  assert.match(html, /Your requested check/i);
  assert.match(html, /Synthetic patient/i);
  assert.match(html, /Not a medical device/i);
  assert.match(html, /Human review required/i);
  assert.match(html, /Demo case persists on this server/i);
  assert.match(html, /Clinician reset available/i);
  assert.doesNotMatch(html, /Add a face check-in/i);
  assert.doesNotMatch(html, /Scan a home monitor display/i);
  assert.match(html, /saves no face image, embedding or identity template/i);
  assert.match(html, /content="http:\/\/localhost\/og\.png"/i);
  assert.match(html, /name="twitter:card" content="summary_large_image"/i);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/i);
});

test("rendered product has one focusable main landmark and no dead queue control", async () => {
  const response = await request();
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.equal((html.match(/<main\b/gi) ?? []).length, 1);
  assert.match(
    html,
    /<a class="skip-link" href="#main-content">Skip to main content<\/a>/i,
  );
  assert.match(
    html,
    /<main id="main-content" class="patient-page" tabindex="-1">/i,
  );
  assert.ok(html.indexOf("skip-link") < html.indexOf("<header"));
  assert.ok(html.indexOf("<header") < html.indexOf("<main"));
  assert.ok(html.indexOf("</main>") < html.indexOf("<footer"));
  assert.doesNotMatch(html, /<button[^>]*case-list__item/i);
  assert.doesNotMatch(
    nextSignalSource,
    /<button\s+className="case-list__item/,
  );
  assert.match(html, /class="mini-chart" role="img" aria-label=/i);
});

test("waiting-room hierarchy keeps immediate actions truthful and secondary options compact", async () => {
  const response = await request();
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.match(html, /What you need to do now/i);
  assert.match(html, /<details class="patient-support-hub">/i);
  assert.match(html, /Medication, appointment and access/i);
  assert.ok(
    html.indexOf("What you need to do now") <
      html.indexOf('class="patient-support-hub"'),
  );
  assert.doesNotMatch(nextSignalSource, /waitingRoomCurrentStep/);
  assert.match(nextSignalSource, /evidenceTimelineState/);
  assert.match(nextSignalSource, /clinical-case-details/);
  assert.match(nextSignalSource, /clinicalEvidenceEmptyTitle/);
  assert.match(nextSignalSource, /const acknowledgeContactRequest = async/);
  assert.match(
    nextSignalSource,
    /Records ownership or disposition only · no call is placed/,
  );
  assert.ok(
    nextSignalSource.indexOf("Assign this synthetic case") <
      nextSignalSource.indexOf('className="clinical-waiting-controls"'),
  );
  assert.ok(
    nextSignalSource.indexOf('className="clinical-waiting-controls"') <
      nextSignalSource.indexOf('<details className="clinical-case-details">'),
  );
  assert.doesNotMatch(
    nextSignalSource,
    /The camera check has not been completed\./,
  );
  assert.match(
    nextSignalSource,
    /role=\{caseLoadStatus === "error" \? "alert" : "status"\}/,
  );
});

test("global CSS defines every custom property it references", () => {
  const definitions = new Set(
    [...globalCssSource.matchAll(/--([a-z0-9-]+)\s*:/gi)].map(
      (match) => match[1],
    ),
  );
  const allowedRuntimeProperties = new Set(["font-geist-sans", "font-geist-mono"]);
  const references = [
    ...globalCssSource.matchAll(/var\(\s*--([a-z0-9-]+)/gi),
  ].map((match) => match[1]);

  for (const reference of references) {
    assert.ok(
      definitions.has(reference) || allowedRuntimeProperties.has(reference),
      `Missing CSS custom property --${reference}`,
    );
  }
});

test("waiting-room operations cannot assign clinical urgency or request synthesis", () => {
  const handlerNames = [
    "requestHumanReview",
    "checkInToWaitingRoom",
    "sendWaitingRoomDelay",
    "startClinicianReview",
  ];

  for (const name of handlerNames) {
    const body = extractNamedHandlerBody(nextSignalSource, name);
    assert.doesNotMatch(
      body,
      /\bsetClinicalUrgency\s*\(/,
      `${name} must not assign clinical urgency`,
    );
    assert.doesNotMatch(
      body,
      /\brequestSummary\s*\(/,
      `${name} must not request clinical synthesis`,
    );
  }
});

test("synthetic chair-stand demo remains countable at normal and throttled frame rates", async () => {
  const { simulateDemoAssessment } = await loadChairStandDemoModel();
  const samplingRates = [
    { label: "60 Hz display", activeFrameStepMs: (1000 / 60) * 4 },
    { label: "30 Hz throttled display", activeFrameStepMs: (1000 / 30) * 4 },
  ];

  for (const { label, activeFrameStepMs } of samplingRates) {
    assert.deepEqual(
      simulateDemoAssessment(activeFrameStepMs),
      {
        validRepetitions: 9,
        partialRepetitions: 1,
        finalPhase: "seated",
      },
      label,
    );
  }
});

test("no-key deterministic current-input demo remains available", async () => {
  delete process.env.OPENAI_API_KEY;
  const response = await request("/api/clinical-summary", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chairStand: {
        validRepetitions: 9,
        baselineRepetitions: 14,
        durationSeconds: 30,
        medianStandTimeSeconds: 1.8,
        paceChangePercent: 24,
        partialRepetitions: 1,
        usedHands: false,
        captureConfidence: 0.91,
      },
      patientContext: {
        patientId: "synthetic-maya-042",
        displayName: "Maya",
        treatmentWeek: 8,
        weightChangeKg: -6.7,
        symptoms: ["lower energy", "reduced appetite"],
        notes:
          "Synthetic scenario: patient reports two missed strength sessions. No dizziness, chest pain, new breathlessness or unsteadiness before the test. The personal baseline is 14 chair stands.",
      },
    }),
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.mode, "demo");
  assert.equal(body.urgency, "priority");
  assert.ok(Array.isArray(body.evidence) && body.evidence.length > 0);
  assert.ok(body.evidence.some((item) => /9 valid chair stands/i.test(item)));
  assert.ok(body.evidence.some((item) => /-6\.7 kg/i.test(item)));
  assert.equal(typeof body.uncertainty, "string");
  assert.equal(typeof body.proposedNextStep, "string");
  assert.equal(typeof body.patientMessage, "string");
});

test("negated free-text chest-pain input is rejected rather than classified urgent", async () => {
  const response = await request("/api/clinical-summary", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(
      clinicalSummaryPayload({
        patientContext: {
          symptoms: ["no chest pain"],
        },
      }),
    ),
  });

  assert.equal(response.status, 400);
  const body = await response.json();
  assert.deepEqual(Object.keys(body), ["error"]);
  assert.doesNotMatch(JSON.stringify(body), /"urgency"\s*:/i);
});

test("valid OpenAI draft merges only headline and uncertainty into the deterministic card", async () => {
  const payload = clinicalSummaryPayload({
    chairStand: {
      validRepetitions: 10,
      baselineRepetitions: 14,
      paceChangePercent: 24,
      partialRepetitions: 1,
    },
    patientContext: {
      symptoms: ["lower energy"],
    },
  });
  delete process.env.OPENAI_API_KEY;
  const deterministicResponse = await request("/api/clinical-summary", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  assert.equal(deterministicResponse.status, 200);
  const deterministicCard = await deterministicResponse.json();

  const draft = openAiDraft({
    headline: "Observed function changed against the recorded baseline",
    uncertainty:
      "The camera estimate is one observation and requires clinician review.",
  });
  let openAiCalls = 0;
  const response = await withMockedOpenAi(
    async () => {
      openAiCalls += 1;
      return Response.json({
        output_text: JSON.stringify(draft),
      });
    },
    () =>
      request("/api/clinical-summary", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
  );

  assert.equal(openAiCalls, 1);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.mode, "ai");
  assert.equal(body.headline, draft.headline);
  assert.equal(body.uncertainty, draft.uncertainty);
  assert.equal(body.urgency, deterministicCard.urgency);
  assert.deepEqual(body.evidence, deterministicCard.evidence);
  assert.equal(
    body.proposedNextStep,
    deterministicCard.proposedNextStep,
    "The server-owned routing action must remain authoritative",
  );
  assert.equal(body.patientMessage, deterministicCard.patientMessage);
});

test("OpenAI request is narrative-only and excludes identity and notes", async () => {
  const patientIdCanary = "PATIENT-ID-CANARY-7f18";
  const displayNameCanary = "Identity Name Canary 7f18";
  const notesCanary = "PRIVATE-NOTES-CANARY-7f18";
  let capturedBody = "";

  const response = await withMockedOpenAi(
    async (init) => {
      capturedBody = String(init.body ?? "");
      return Response.json({
        output_text: JSON.stringify(openAiDraft()),
      });
    },
    () =>
      request("/api/clinical-summary", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          clinicalSummaryPayload({
            patientContext: {
              patientId: patientIdCanary,
              displayName: displayNameCanary,
              notes: notesCanary,
              symptoms: ["lower energy"],
            },
          }),
        ),
      }),
  );

  assert.equal(response.status, 200);
  assert.ok(capturedBody, "Expected one OpenAI request body to be captured");
  const requestBody = JSON.parse(capturedBody);
  const schema = requestBody?.text?.format?.schema;
  assert.ok(schema && typeof schema === "object", "Missing response schema");
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(Object.keys(schema.properties).sort(), [
    "headline",
    "uncertainty",
  ]);
  assert.deepEqual([...schema.required].sort(), ["headline", "uncertainty"]);

  const modelText = requestBody?.input?.[0]?.content?.[0]?.text;
  assert.equal(typeof modelText, "string");
  assert.doesNotMatch(modelText, /"(?:patientId|displayName|notes)"\s*:/);
  assert.doesNotMatch(modelText, new RegExp(patientIdCanary));
  assert.doesNotMatch(modelText, new RegExp(displayNameCanary));
  assert.doesNotMatch(modelText, new RegExp(notesCanary));
});

test("configured OpenAI failures return no evidence card", async () => {
  const scenarios = [
    {
      label: "upstream 503",
      response: () =>
        Response.json(
          { error: { message: "temporarily unavailable" } },
          { status: 503 },
        ),
    },
    {
      label: "model refusal",
      response: () =>
        Response.json({
          output: [
            {
              content: [
                {
                  type: "refusal",
                  refusal: "Unable to produce the requested draft.",
                },
              ],
            },
          ],
        }),
    },
    {
      label: "invalid structured output",
      response: () =>
        Response.json({
          output_text: JSON.stringify({
            headline: "Incomplete draft",
            urgency: "urgent",
          }),
        }),
    },
  ];

  for (const scenario of scenarios) {
    let openAiCalls = 0;
    const response = await withMockedOpenAi(
      () => {
        openAiCalls += 1;
        return scenario.response();
      },
      () =>
        request("/api/clinical-summary", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(clinicalSummaryPayload()),
        }),
    );

    assert.equal(openAiCalls, 1, scenario.label);
    assert.equal(response.status, 502, scenario.label);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    assert.deepEqual(
      Object.keys(body).sort(),
      ["code", "error"],
      `${scenario.label} must not return card fields`,
    );
    assert.equal(body.code, "synthesis_unavailable", scenario.label);
  }
});

test("face-like symptom labels are rejected before any model call", async () => {
  let openAiCalls = 0;
  const response = await withMockedOpenAi(
    () => {
      openAiCalls += 1;
      return Response.json({
        output_text: JSON.stringify(openAiDraft()),
      });
    },
    () =>
      request("/api/clinical-summary", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          clinicalSummaryPayload({
            patientContext: {
              symptoms: ["brow movement observed"],
            },
          }),
        ),
      }),
  );

  assert.equal(response.status, 400);
  assert.equal(openAiCalls, 0);
  const body = await response.json();
  assert.deepEqual(Object.keys(body), ["error"]);
  assert.match(body.error, /supported structured label/i);
});

test("clinical summary route rejects incomplete measurement payloads", async () => {
  const response = await request("/api/clinical-summary", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chairStand: {}, patientContext: {} }),
  });
  assert.equal(response.status, 400);
});

test("clinical summary route rejects face context so it cannot alter urgency", async () => {
  const response = await request("/api/clinical-summary", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chairStand: {
        validRepetitions: 10,
        baselineRepetitions: 14,
        durationSeconds: 30,
      },
      patientContext: {
        patientId: "synthetic-test",
        symptoms: ["lower energy"],
      },
      faceCheckIn: {
        selfReportedFeeling: "low",
        observedMovements: { browMovement: true },
      },
    }),
  });
  assert.equal(response.status, 400);
});

test("face completion remains context-only and cannot change clinical synthesis", () => {
  const handler = extractArrowFunctionBody(
    nextSignalSource,
    "const handleFaceCheckInComplete",
  );

  assert.match(handler, /\bsetFaceCheckIn\s*\(/);
  assert.match(handler, /\bsetShowFaceCheckIn\s*\(\s*false\s*\)/);
  assert.doesNotMatch(
    handler,
    /\b(?:[A-Za-z_$][\w$]*Summary|setSummary[\w$]*|setCaseStatus|setUrgency|setQueue[\w$]*|setQuestion[\w$]*)\s*\(/,
  );
  assert.doesNotMatch(handler, /\bfetch\s*\(|\/api\/clinical-summary\b/);
});

test("synthesis failure cannot substitute an unrelated case or enable approval", () => {
  const synthesis = extractArrowFunctionBody(
    nextSignalSource,
    "const createClinicalSummary",
  );

  assert.doesNotMatch(
    nextSignalSource,
    /\bFALLBACK_SUMMARY\b/,
    "A failed request must remain unavailable rather than show a fixed patient case",
  );
  assert.match(synthesis, /isClinicalSummary\s*\(\s*responseData\s*\)/);
  assert.doesNotMatch(
    synthesis,
    /catch[\s\S]*?setSummary\s*\(\s*[A-Z][A-Z0-9_]*\s*\)/,
    "The error path must not promote a static summary to valid evidence",
  );
  assert.match(
    nextSignalSource,
    /disabled=\{[^}]*summaryLoading[^}]*!summary[^}]*\}/,
    "Approval must remain disabled until a validated summary exists",
  );
});

test("rendered product preserves the longitudinal GLP-1 next-signal adherence loop", async () => {
  const response = await request();
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.match(html, /GLP-1 support/i);
  assert.match(html, /Treatment trajectory/i);
  assert.match(
    html,
    /Weight changed from 92\.4 to 86\.3 kilograms over seven weeks/i,
  );
  assert.match(html, /Your requested check/i);
  assert.match(html, /Captured in the latest weekly check-in/i);
  assert.match(html, /Two planned resistance sessions were missed/i);
  assert.match(html, /Check in for/i);
  assert.match(nextSignalSource, /Start 30-second movement check/i);

  assert.doesNotMatch(html, /Optional patient context/i);
  assert.doesNotMatch(html, /Confirmed home reading/i);
  assert.doesNotMatch(
    extractArrowFunctionBody(nextSignalSource, "const createClinicalSummary"),
    /\bfaceCheckIn\b|describeFace/i,
  );
  assert.match(nextSignalSource, /context_only/);
  assert.match(nextSignalSource, /excluded_from_ai_urgency/);
});

test("face camera and model setup remain behind explicit consent", () => {
  const startCamera = extractArrowFunctionBody(
    faceCheckInSource,
    "const startCamera",
  );
  const setupPatterns = [
    ["camera access", /\bgetUserMedia\b/g],
    ["vision module loading", /import\(\s*["']@mediapipe\/tasks-vision["']\s*\)/g],
    ["vision runtime setup", /\bFilesetResolver\.forVisionTasks\b/g],
    ["face model setup", /\bFaceLandmarker\.createFromOptions\b/g],
  ];
  const firstSetupIndex = Math.min(
    ...setupPatterns
      .map(([, pattern]) => startCamera.search(new RegExp(pattern.source)))
      .filter((index) => index >= 0),
  );

  assert.match(
    faceCheckInSource,
    /<input[\s\S]{0,240}?type="checkbox"[\s\S]{0,240}?checked=\{consented\}[\s\S]{0,240}?setConsented/,
  );
  assert.match(faceCheckInSource, /disabled=\{[^}]*!consented[^}]*\}/);
  assert.ok(Number.isFinite(firstSetupIndex), "Camera/model setup must exist");
  assert.match(
    startCamera.slice(0, firstSetupIndex),
    /if\s*\([^)]*!consented[^)]*\)\s*return\s*;/,
  );

  for (const [label, pattern] of setupPatterns) {
    const total = faceCheckInSource.match(pattern)?.length ?? 0;
    const guarded = startCamera.match(pattern)?.length ?? 0;
    assert.ok(total > 0, `Missing ${label}`);
    assert.equal(
      guarded,
      total,
      `${label} must occur only inside the consent-guarded startCamera function`,
    );
  }
});

test("face check-in has no direct patient-data export, storage or logging path", () => {
  const forbiddenMechanisms = [
    ["direct HTTP request", /\bfetch\s*\(/],
    ["beacon", /\bsendBeacon\s*\(/],
    ["XMLHttpRequest", /\bXMLHttpRequest\b/],
    ["WebSocket", /\bWebSocket\b/],
    ["EventSource", /\bEventSource\b/],
    ["browser storage", /\b(?:localStorage|sessionStorage|indexedDB|CacheStorage)\b/],
    ["cookie write", /\bdocument\s*\.\s*cookie\b/],
    ["console logging", /\bconsole\s*\.\s*(?:log|info|warn|error|debug|trace)\s*\(/],
    [
      "image export",
      /\b(?:toDataURL|toBlob|drawImage|getImageData|createImageBitmap|takePhoto|ImageCapture)\b/,
    ],
    ["encoded payload", /\b(?:FileReader|FormData)\b|data:image|base64/i],
  ];

  for (const [label, pattern] of forbiddenMechanisms) {
    assert.doesNotMatch(faceCheckInSource, pattern, `Unexpected ${label} path`);
  }
});

test("device route requires confirmation and preserves explicit units", async () => {
  const onePixelPng =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const response = await request("/api/device-reading", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image: onePixelPng }),
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.mode, "demo");
  assert.equal(body.measurementType, "unknown");
  assert.equal(body.needsConfirmation, true);
  assert.equal(body.values.glucoseUnit, null);
  assert.equal(body.values.systolic, null);
});

test("device route rejects mismatched image data", async () => {
  const response = await request("/api/device-reading", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      image: "data:image/png;base64,aGVsbG8gd29ybGQ=",
    }),
  });
  assert.equal(response.status, 400);
});
