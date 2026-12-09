# EyeMotionDetect

Browser-based hands-free MCQ exam platform controlled via real-time eye gaze tracking (Edge-AI), combining MediaPipe Face Landmarker, a Rust WebAssembly math core (`crates/gaze-core`), Next.js 15 (`apps/web`), and NestJS 11 + PostgreSQL 17 (`apps/api`).

## Requirements

- Node.js 22+ & `pnpm` 10+
- Docker & Docker Compose (PostgreSQL 17 + pgAdmin4)
- Rust toolchain with `wasm32-unknown-unknown` target (only if rebuilding `apps/web/public/wasm/gaze_core.wasm`)

## Quickstart

```bash
pnpm install
pnpm run docker:up
pnpm run dev
```

- Web: http://localhost:3000
- API: http://localhost:3001
- pgAdmin4: http://localhost:5050 (`admin@eyemotiondetect.dev` / `admin123456`)
- Default local app admin: `admin@eyemotiondetect.dev` / `admin`
- Local Postgres: `localhost:5432`, DB `gaze_dev`, user `gaze`, pass `gaze_dev_pass`

## Common Scripts

```bash
pnpm run lint        # ESLint across web + api
pnpm run test        # API Jest + Web contract tests + Rust cargo test
pnpm run build       # Production build (web + api)
pnpm run build:wasm  # Rebuild crates/gaze-core -> apps/web/public/wasm/gaze_core.wasm
pnpm run test:eval   # Python benchmark suite (evaluation/benchmark_suite.py)
```

Optional manual TypeORM migrations:

```bash
cd apps/api && pnpm typeorm migration:run -d src/data-source.ts
```
