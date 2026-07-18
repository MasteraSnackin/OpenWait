import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(
  new URL("../app/components/AppointmentReadinessCheck.tsx", import.meta.url),
  "utf8",
);

test("appointment readiness is explicitly started and reports separate device states", () => {
  assert.match(source, /export type AppointmentDeviceStatus\s*=/);
  for (const status of ["not-tested", "testing", "passed", "failed"]) {
    assert.match(source, new RegExp(`['\"]${status}['\"]`));
  }
  assert.match(source, /onClick=\{\(\) => void runDeviceTest\(\)\}/);
  assert.doesNotMatch(source, /useEffect\(\(\) => \{\s*void runDeviceTest\(\)/);
  assert.match(source, /role="status"/);
  assert.match(source, /aria-live="polite"/);
  assert.match(source, /role="alert"/);
});

test("video checks camera and microphone while phone checks microphone only", () => {
  assert.match(source, /getUserMedia\(\{\s*audio: true,/s);
  assert.match(source, /mode === "video"[\s\S]*?video:[\s\S]*?: false/);
  assert.match(source, /<video[\s\S]*?autoPlay[\s\S]*?muted[\s\S]*?playsInline/);
  assert.match(source, /Local camera preview/i);
  assert.match(source, /does not start, join or change a\s+real appointment/i);
});

test("media remains local and every stream lifecycle path uses track cleanup", () => {
  assert.match(source, /getTracks\(\)\.forEach/);
  assert.match(source, /track\.stop\(\)/);
  assert.match(source, /useEffect\(\(\) => releaseMedia, \[releaseMedia\]\)/);
  assert.match(source, /const closeCheck[\s\S]*?releaseMedia\(\)[\s\S]*?onClose\(\)/);
  assert.match(source, /const runDeviceTest[\s\S]*?releaseMedia\(\)/);
  assert.doesNotMatch(
    source,
    /\b(?:fetch|MediaRecorder|localStorage|sessionStorage|indexedDB)\b/,
  );
  assert.match(source, /No recording or upload/i);
});
