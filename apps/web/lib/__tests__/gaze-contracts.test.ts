import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BlinkEventCode,
  SaccadeEventCode,
  SHARED_GAZE_BUFFER_BYTE_LENGTH,
  SHARED_GAZE_BUFFER_LENGTH,
  SharedGazeBuffer,
  SharedGazeSlot,
} from '../gaze-bridge/engine';
import { loadGazeCoreWasm, WasmGazeEngine } from '../wasm-pkg';
import { buildFeatureVector18D, expand7Dto18D } from '../gaze/feature-extractor';
import { PolynomialGazeMapper } from '../gaze/polynomial';
import { getActionFromGrid, getGridCell } from '../gaze/grid-mapper';
import type { CalibrationSample } from '../gaze/types';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(TEST_DIR, '../..');
const REPO_ROOT = path.resolve(WEB_ROOT, '../..');
const WASM_PATH = path.join(WEB_ROOT, 'public/wasm/gaze_core.wasm');

const EXPECTED_WASM_EXPORTS = [
  'memory',
  'gaze_get_input_buffer_ptr',
  'gaze_get_output_buffer_ptr',
  'gaze_get_weights_buffer_ptr',
  'gaze_get_metrics_buffer_ptr',
  'gaze_engine_create',
  'gaze_engine_destroy',
  'gaze_engine_process_frame',
  'gaze_engine_add_calibration_sample',
  'gaze_engine_add_calibration_feature18',
  'gaze_engine_add_calibration_feature7',
  'gaze_engine_calibrate_and_export',
  'gaze_engine_import_weights',
  'gaze_engine_clear_calibration',
  'gaze_engine_add_drift_sample',
  'gaze_engine_add_target',
  'gaze_engine_clear_targets',
  'gaze_engine_set_ear_baseline',
  'gaze_engine_set_screen_size',
  'gaze_engine_set_pursuit_target',
] as const;

function makeCenteredLandmarks(): Float64Array {
  const buf = new Float64Array(33);
  buf[0] = 0.45; buf[1] = 0.5;
  buf[2] = 0.35; buf[3] = 0.5;
  buf[4] = 0.55; buf[5] = 0.5;
  buf[6] = 0.65; buf[7] = 0.5;
  for (let i = 0; i < 5; i++) {
    buf[8 + i * 2] = 0.4;
    buf[9 + i * 2] = 0.5;
    buf[18 + i * 2] = 0.6;
    buf[19 + i * 2] = 0.5;
  }
  buf[28] = 0.3;
  buf[29] = 0.3;
  buf[30] = 0.0;
  buf[31] = 0.0;
  buf[32] = 0.0;
  return buf;
}

test('SharedGazeBuffer enforces 16-slot Float64Array ABI and slot roundtrip', () => {
  assert.equal(SHARED_GAZE_BUFFER_LENGTH, 16);
  assert.equal(SHARED_GAZE_BUFFER_BYTE_LENGTH, 128);
  assert.equal(Object.keys(SharedGazeSlot).length, 16);

  const shared = new SharedGazeBuffer();
  const raw = shared.getRawView();
  assert.ok(raw instanceof Float64Array);
  assert.equal(raw.length, 16);

  shared.writeSnapshot({
    rawX: 120.5,
    rawY: 240.25,
    driftX: 121.0,
    driftY: 241.0,
    filteredX: 122.0,
    filteredY: 242.0,
    smoothX: 123.0,
    smoothY: 243.0,
    snappedX: 150.0,
    snappedY: 250.0,
    activeTargetId: 2,
    blinkEventCode: BlinkEventCode.SHORT_BLINK,
    blinkDurationMs: 180,
    saccadeEventCode: SaccadeEventCode.PREV,
    pursuitProgress: 0.75,
    isValid: true,
  });

  assert.equal(raw[SharedGazeSlot.ACTIVE_TARGET_ID], 2);
  assert.equal(raw[SharedGazeSlot.BLINK_EVENT_CODE], BlinkEventCode.SHORT_BLINK);
  assert.equal(raw[SharedGazeSlot.SACCADE_EVENT_CODE], SaccadeEventCode.PREV);
  assert.equal(raw[SharedGazeSlot.IS_VALID], 1.0);

  const snap = shared.readSnapshot();
  assert.equal(snap.rawX, 120.5);
  assert.equal(snap.snappedX, 150.0);
  assert.equal(snap.activeTargetId, 2);
  assert.equal(snap.blinkEventCode, BlinkEventCode.SHORT_BLINK);
  assert.equal(snap.saccadeEventCode, SaccadeEventCode.PREV);
  assert.equal(snap.pursuitProgress, 0.75);
  assert.equal(snap.isValid, true);
});

test('Precompiled gaze_core.wasm satisfies C-ABI exports and SharedGazeBuffer layout', async () => {
  const bytes = fs.readFileSync(WASM_PATH);
  const wasmArrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const exports = await loadGazeCoreWasm(wasmArrayBuffer);

  for (const name of EXPECTED_WASM_EXPORTS) {
    assert.ok(name in exports, `Missing WASM export: ${name}`);
  }

  const engine = new WasmGazeEngine(exports, 1920, 1080);
  try {
    engine.setInputLandmarks(makeCenteredLandmarks());
    const out = engine.processFrame(100.0, 0.016);
    assert.equal(out.isValid, true);
    assert.ok(Math.abs(out.smoothX - 960) < 100, `Unexpected smoothX: ${out.smoothX}`);
    assert.ok(Math.abs(out.smoothY - 540) < 100, `Unexpected smoothY: ${out.smoothY}`);

    const shared = new SharedGazeBuffer();
    engine.copyOutputRaw(shared.getRawView());
    const snap = shared.readSnapshot();
    assert.equal(snap.rawX, out.rawX);
    assert.equal(snap.snappedY, out.snappedY);
    assert.equal(snap.isValid, true);
  } finally {
    engine.destroy();
  }
});

test('WASM and TypeScript 18D Huber Ridge calibration match numerically', async () => {
  const bytes = fs.readFileSync(WASM_PATH);
  const wasmArrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const exports = await loadGazeCoreWasm(wasmArrayBuffer);
  const engine = new WasmGazeEngine(exports, 1920, 1080);

  try {
    const samples: CalibrationSample[] = [];
    for (let i = 0; i < 36; i++) {
      const lx = 0.2 + (i % 6) * 0.12;
      const ly = 0.2 + Math.floor(i / 6) * 0.12;
      const rx = lx + 0.01;
      const ry = ly - 0.01;
      const pitch = ((i % 5) - 2) * 0.04;
      const yaw = ((i % 7) - 3) * 0.03;
      const roll = ((i % 3) - 1) * 0.02;

      const f18 = expand7Dto18D([lx, ly, rx, ry, pitch, yaw, roll]);
      assert.equal(f18.length, 18);
      assert.deepEqual(
        f18,
        buildFeatureVector18D(lx, ly, rx, ry, pitch, yaw, roll, 0.12, 0.0, 0.0),
      );

      const screenX = 180 + lx * 1450 + yaw * 120 + lx * lx * 80;
      const screenY = 110 + ly * 820 + pitch * 90 + ly * ly * 45;

      engine.addCalibrationFeature7(lx, ly, rx, ry, pitch, yaw, roll, screenX, screenY);
      samples.push({
        features: f18,
        screenX,
        screenY,
        timestamp: 1000 + i * 16,
      });
    }

    const wasmCal = engine.calibrateAndExport();
    assert.ok(wasmCal !== null, 'WASM calibration failed');

    const tsMapper = new PolynomialGazeMapper();
    const tsMetrics = tsMapper.fit(samples);

    assert.ok(
      Math.abs(wasmCal.metrics.mae2D - tsMetrics.mae2D) < 1e-2,
      `MAE mismatch: wasm=${wasmCal.metrics.mae2D} ts=${tsMetrics.mae2D}`,
    );

    for (let j = 0; j < 18; j++) {
      assert.ok(
        Math.abs(wasmCal.coeffsX[j] - tsMapper.coeffsX[j]) < 1e-2,
        `coeffsX[${j}] diverged: wasm=${wasmCal.coeffsX[j]} ts=${tsMapper.coeffsX[j]}`,
      );
      assert.ok(
        Math.abs(wasmCal.coeffsY[j] - tsMapper.coeffsY[j]) < 1e-2,
        `coeffsY[${j}] diverged: wasm=${wasmCal.coeffsY[j]} ts=${tsMapper.coeffsY[j]}`,
      );
    }
  } finally {
    engine.destroy();
  }
});

test('Grid 3x3 mapper invariants match ACTION_LAYOUT and clamp out-of-bounds', () => {
  const expected = [
    ['A', 'SAFE_MARGIN', 'B'],
    ['PREV', 'DEADZONE', 'NEXT'],
    ['C', 'SUBMIT', 'D'],
  ];

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const cell = getGridCell((col + 0.5) * 300, (row + 0.5) * 200, 900, 600);
      assert.deepEqual(cell, { row, col });
      assert.equal(getActionFromGrid(row, col), expected[row][col]);
    }
  }

  assert.deepEqual(getGridCell(-50, -20, 900, 600), { row: 0, col: 0 });
  assert.deepEqual(getGridCell(9999, 9999, 900, 600), { row: 2, col: 2 });
  assert.equal(getActionFromGrid(-1, 5), 'DEADZONE');
});

test('Architecture guard: no @tensorflow/* dependencies in any package.json', () => {
  const pkgPaths = [
    path.join(REPO_ROOT, 'package.json'),
    path.join(REPO_ROOT, 'apps/web/package.json'),
    path.join(REPO_ROOT, 'apps/api/package.json'),
  ];

  for (const pkgPath of pkgPaths) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];
    const forbidden = allDeps.filter((dep) => dep.startsWith('@tensorflow/'));
    assert.deepEqual(forbidden, [], `Forbidden TensorFlow dependency in ${pkgPath}: ${forbidden}`);
  }
});

test('Accessibility & 144Hz cursor hot-path contracts', () => {
  const cursorSrc = fs.readFileSync(path.join(WEB_ROOT, 'lib/gaze/mouse-controller.ts'), 'utf8');
  assert.match(cursorSrc, /translate3d\(/, 'Cursor must position via GPU-composited translate3d');

  const providerSrc = fs.readFileSync(
    path.join(WEB_ROOT, 'components/gaze/GazeProvider.tsx'),
    'utf8',
  );
  assert.match(
    providerSrc,
    /getSharedBuffer\s*:\s*\(\)\s*=>\s*SharedGazeBuffer\s*\|\s*null/,
    'GazeProvider must expose getSharedBuffer for zero-copy rAF HUD consumers',
  );

  const rustLibSrc = fs.readFileSync(path.join(REPO_ROOT, 'crates/gaze-core/src/lib.rs'), 'utf8');
  assert.match(
    rustLibSrc,
    new RegExp(`OUTPUT_PRED_LEN\\s*:\\s*usize\\s*=\\s*${SHARED_GAZE_BUFFER_LENGTH}\\b`),
    'Rust OUTPUT_PRED_LEN must stay locked to SHARED_GAZE_BUFFER_LENGTH (16) for WASM ABI compatibility',
  );

  const mcqSrc = fs.readFileSync(path.join(WEB_ROOT, 'components/mcq/MCQBoard.tsx'), 'utf8');
  assert.match(mcqSrc, /<h1[^>]*text-2xl/, 'Question heading must remain >= 24px (text-2xl)');

  const examSrc = fs.readFileSync(
    path.join(WEB_ROOT, 'app/user/exams/session/[sessionId]/page.tsx'),
    'utf8',
  );
  assert.match(examSrc, /vi-VN/, 'Exam session must preserve Vietnamese TTS (vi-VN)');
  assert.match(examSrc, /faceLoss|setIsPaused/, 'Exam session must auto-pause on face loss');
});
