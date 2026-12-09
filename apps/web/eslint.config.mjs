import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "alert",
          message:
            "Blocking browser dialogs trap motor-impaired gaze users. Use a gaze-accessible React modal or toast instead.",
        },
        {
          name: "confirm",
          message:
            "Blocking browser dialogs trap motor-impaired gaze users. Use a Gaze-Aware Modal or Smooth Pursuit Orbit instead.",
        },
        {
          name: "prompt",
          message:
            "Blocking browser dialogs trap motor-impaired gaze users. Use an in-app gaze-accessible modal instead.",
        },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "window",
          property: "alert",
          message:
            "Blocking browser dialogs trap motor-impaired gaze users. Use a gaze-accessible React modal or toast instead.",
        },
        {
          object: "window",
          property: "confirm",
          message:
            "Blocking browser dialogs trap motor-impaired gaze users. Use a Gaze-Aware Modal or Smooth Pursuit Orbit instead.",
        },
        {
          object: "window",
          property: "prompt",
          message:
            "Blocking browser dialogs trap motor-impaired gaze users. Use an in-app gaze-accessible modal instead.",
        },
        {
          object: "globalThis",
          property: "alert",
          message:
            "Blocking browser dialogs trap motor-impaired gaze users. Use a gaze-accessible React modal or toast instead.",
        },
        {
          object: "globalThis",
          property: "confirm",
          message:
            "Blocking browser dialogs trap motor-impaired gaze users. Use a Gaze-Aware Modal or Smooth Pursuit Orbit instead.",
        },
        {
          object: "globalThis",
          property: "prompt",
          message:
            "Blocking browser dialogs trap motor-impaired gaze users. Use an in-app gaze-accessible modal instead.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@tensorflow/tfjs",
              message:
                "TensorFlow.js is banned in the gaze pipeline. Use the 18D Huber IRLS Ridge SVD Rust WASM core (crates/gaze-core) and PolynomialGazeMapper.",
            },
          ],
          patterns: [
            {
              group: ["@tensorflow/*"],
              message:
                "TensorFlow.js packages are banned in the gaze pipeline. Use crates/gaze-core (WASM) instead.",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "app/user/exams/**/*.{ts,tsx}",
      "components/mcq/**/*.{ts,tsx}",
      "components/gaze/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@tensorflow/tfjs",
              message:
                "TensorFlow.js is banned in the gaze pipeline. Use crates/gaze-core (WASM) instead.",
            },
            {
              name: "@radix-ui/react-alert-dialog",
              message:
                "Pointer-only AlertDialog traps motor-impaired gaze users in exam/gaze views. Use a gaze-accessible modal whose buttons are registered via registerMagneticTargets.",
            },
            {
              name: "@/components/ui/alert-dialog",
              message:
                "Pointer-only AlertDialog traps motor-impaired gaze users in exam/gaze views. Use a gaze-accessible modal whose buttons are registered via registerMagneticTargets.",
            },
          ],
          patterns: [
            {
              group: ["@tensorflow/*"],
              message:
                "TensorFlow.js packages are banned in the gaze pipeline. Use crates/gaze-core (WASM) instead.",
            },
            {
              group: ["**/ui/alert-dialog"],
              message:
                "Pointer-only AlertDialog traps motor-impaired gaze users in exam/gaze views. Use a gaze-accessible modal whose buttons are registered via registerMagneticTargets.",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
