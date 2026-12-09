# AGENTS.md — EyeMotionDetect

Hands-free gaze-controlled MCQ exam platform for upper-limb motor-impaired users (WCAG AAA).

## Domain & Architecture Judgment
- **Hands-free UX:** Never require pointer or keyboard precision for critical exam flows. Every confirmation or destructive action (submit, reset/recalibrate, exit) must use a gaze-accessible React modal or Smooth Pursuit Orbit target registered via `registerMagneticTargets`.
- **144Hz Cursor Path:** Keep per-frame gaze coordinates and live gaze indicators off React state. Mutate DOM refs (`translate3d` / direct DOM updates) inside `requestAnimationFrame` and keep React `stats` updates throttled (~30Hz).
- **WASM ↔ TS Parity:** `crates/gaze-core` and `apps/web/lib/{wasm-pkg,gaze-bridge,gaze}` share the 18D feature vector and 16-slot `Float64Array` `SharedGazeBuffer` ABI (`SharedGazeSlot`). If the `wasm32-unknown-unknown` target is unavailable locally, keep the prebuilt `gaze_core.wasm` ABI backward-compatible and verify parity with `pnpm run test`.
- **Exam Accessibility:** Preserve readable question typography (>= 24px), generous target separation, Vietnamese TTS (`vi-VN`), and automatic exam timer pause on face loss or confirmation overlays.
