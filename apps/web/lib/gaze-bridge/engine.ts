/**
 * Zero-copy SharedArrayBuffer bridge and optional WebSocket R&D client for gaze pipeline.
 */

export interface MagneticTargetSpec {
  id: number;
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  gravityRadius?: number;
}

export interface AccessibilityProfileConfig {
  dominantEye: 'both' | 'left' | 'right';
  triggerMode: 'blink' | 'dwell';
  dwellTimeMs: number;
  blinkDurationMs: number;
  ttsEnabled: boolean;
  magneticStrength: number;
}

export const DEFAULT_ACCESSIBILITY_PROFILE: AccessibilityProfileConfig = {
  dominantEye: 'both',
  triggerMode: 'blink',
  dwellTimeMs: 1200,
  blinkDurationMs: 350,
  ttsEnabled: true,
  magneticStrength: 1.0,
};

export interface GazeSnapshot {
  rawX: number;
  rawY: number;
  driftX: number;
  driftY: number;
  filteredX: number;
  filteredY: number;
  smoothX: number;
  smoothY: number;
  snappedX: number;
  snappedY: number;
  activeTargetId: number;
  blinkEventCode: number;
  blinkDurationMs: number;
  saccadeEventCode: number;
  pursuitProgress: number;
  isValid: boolean;
}

export const SHARED_GAZE_BUFFER_LENGTH = 16 as const;
export const SHARED_GAZE_BUFFER_BYTE_LENGTH = SHARED_GAZE_BUFFER_LENGTH * Float64Array.BYTES_PER_ELEMENT;

export const SharedGazeSlot = {
  RAW_X: 0,
  RAW_Y: 1,
  DRIFT_X: 2,
  DRIFT_Y: 3,
  FILTERED_X: 4,
  FILTERED_Y: 5,
  SMOOTH_X: 6,
  SMOOTH_Y: 7,
  SNAPPED_X: 8,
  SNAPPED_Y: 9,
  ACTIVE_TARGET_ID: 10,
  BLINK_EVENT_CODE: 11,
  BLINK_DURATION_MS: 12,
  SACCADE_EVENT_CODE: 13,
  PURSUIT_PROGRESS: 14,
  IS_VALID: 15,
} as const;

export type SharedGazeSlotIndex = (typeof SharedGazeSlot)[keyof typeof SharedGazeSlot];

export const BlinkEventCode = {
  NONE: 0,
  SHORT_BLINK: 1,
  DWELL_CONFIRM: 2,
} as const;

export const SaccadeEventCode = {
  NONE: 0,
  NEXT: 1,
  PREV: 2,
} as const;

/**
 * Shared memory buffer of 16 f64 elements (matching crates/gaze-core OUTPUT_PRED_BUFFER).
 */
export class SharedGazeBuffer {
  public readonly isShared: boolean;
  public readonly buffer: SharedArrayBuffer | ArrayBuffer;
  private readonly f64: Float64Array;

  constructor(existingBuffer?: SharedArrayBuffer | ArrayBuffer) {
    if (existingBuffer) {
      this.buffer = existingBuffer;
      this.isShared =
        typeof SharedArrayBuffer !== 'undefined' && existingBuffer instanceof SharedArrayBuffer;
      this.f64 = new Float64Array(this.buffer, 0, SHARED_GAZE_BUFFER_LENGTH);
    } else {
      const canUseShared =
        typeof SharedArrayBuffer !== 'undefined' &&
        typeof globalThis !== 'undefined' &&
        Boolean((globalThis as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated);

      if (canUseShared) {
        this.buffer = new SharedArrayBuffer(SHARED_GAZE_BUFFER_BYTE_LENGTH);
        this.isShared = true;
      } else {
        this.buffer = new ArrayBuffer(SHARED_GAZE_BUFFER_BYTE_LENGTH);
        this.isShared = false;
      }
      this.f64 = new Float64Array(this.buffer, 0, SHARED_GAZE_BUFFER_LENGTH);
    }
  }

  writeSnapshot(data: Partial<GazeSnapshot> | Float64Array | number[]): void {
    if (data instanceof Float64Array || Array.isArray(data)) {
      for (let i = 0; i < SHARED_GAZE_BUFFER_LENGTH; i++) {
        this.f64[i] = data[i] ?? 0;
      }
      return;
    }

    const d = data as Partial<GazeSnapshot>;
    this.f64[SharedGazeSlot.RAW_X] = d.rawX ?? 0;
    this.f64[SharedGazeSlot.RAW_Y] = d.rawY ?? 0;
    this.f64[SharedGazeSlot.DRIFT_X] = d.driftX ?? 0;
    this.f64[SharedGazeSlot.DRIFT_Y] = d.driftY ?? 0;
    this.f64[SharedGazeSlot.FILTERED_X] = d.filteredX ?? 0;
    this.f64[SharedGazeSlot.FILTERED_Y] = d.filteredY ?? 0;
    this.f64[SharedGazeSlot.SMOOTH_X] = d.smoothX ?? 0;
    this.f64[SharedGazeSlot.SMOOTH_Y] = d.smoothY ?? 0;
    this.f64[SharedGazeSlot.SNAPPED_X] = d.snappedX ?? 0;
    this.f64[SharedGazeSlot.SNAPPED_Y] = d.snappedY ?? 0;
    this.f64[SharedGazeSlot.ACTIVE_TARGET_ID] = d.activeTargetId ?? -1;
    this.f64[SharedGazeSlot.BLINK_EVENT_CODE] = d.blinkEventCode ?? BlinkEventCode.NONE;
    this.f64[SharedGazeSlot.BLINK_DURATION_MS] = d.blinkDurationMs ?? 0;
    this.f64[SharedGazeSlot.SACCADE_EVENT_CODE] = d.saccadeEventCode ?? SaccadeEventCode.NONE;
    this.f64[SharedGazeSlot.PURSUIT_PROGRESS] = d.pursuitProgress ?? 0;
    this.f64[SharedGazeSlot.IS_VALID] = d.isValid ? 1.0 : 0.0;
  }

  readSnapshot(): GazeSnapshot {
    return {
      rawX: this.f64[SharedGazeSlot.RAW_X],
      rawY: this.f64[SharedGazeSlot.RAW_Y],
      driftX: this.f64[SharedGazeSlot.DRIFT_X],
      driftY: this.f64[SharedGazeSlot.DRIFT_Y],
      filteredX: this.f64[SharedGazeSlot.FILTERED_X],
      filteredY: this.f64[SharedGazeSlot.FILTERED_Y],
      smoothX: this.f64[SharedGazeSlot.SMOOTH_X],
      smoothY: this.f64[SharedGazeSlot.SMOOTH_Y],
      snappedX: this.f64[SharedGazeSlot.SNAPPED_X],
      snappedY: this.f64[SharedGazeSlot.SNAPPED_Y],
      activeTargetId: Math.round(this.f64[SharedGazeSlot.ACTIVE_TARGET_ID]),
      blinkEventCode: Math.round(this.f64[SharedGazeSlot.BLINK_EVENT_CODE]),
      blinkDurationMs: this.f64[SharedGazeSlot.BLINK_DURATION_MS],
      saccadeEventCode: Math.round(this.f64[SharedGazeSlot.SACCADE_EVENT_CODE]),
      pursuitProgress: this.f64[SharedGazeSlot.PURSUIT_PROGRESS],
      isValid: this.f64[SharedGazeSlot.IS_VALID] > 0.5,
    };
  }

  getRawView(): Float64Array {
    return this.f64;
  }
}

export type WebSocketGazeCallback = (data: {
  rawX: number;
  rawY: number;
  smoothX: number;
  smoothY: number;
  snappedX?: number;
  snappedY?: number;
  targetId?: number;
  gesture?: 'blink' | 'saccade_next' | 'saccade_prev' | 'pursuit_confirm';
}) => void;

/**
 * Optional WebSocket client to connect to local python daemon (ws://127.0.0.1:8765)
 * for RTX 3050 deep model / benchmark R&D.
 */
export class WebSocketGazeClient {
  private url: string;
  private ws: WebSocket | null = null;
  private onGazeData: WebSocketGazeCallback | null = null;
  private shouldReconnect = true;
  private reconnectTimer: number | null = null;
  public isConnected = false;

  constructor(url = 'ws://127.0.0.1:8765') {
    this.url = url;
  }

  connect(onGazeData: WebSocketGazeCallback): void {
    if (typeof window === 'undefined') return;
    this.onGazeData = onGazeData;
    this.shouldReconnect = true;
    this.initSocket();
  }

  private initSocket(): void {
    try {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = () => {
        this.isConnected = true;
      };

      this.ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (this.onGazeData && parsed.rawX !== undefined) {
            this.onGazeData(parsed);
          }
        } catch {
          // ignore malformed frame
        }
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        this.scheduleReconnect();
      };

      this.ws.onerror = () => {
        this.isConnected = false;
      };
    } catch {
      this.isConnected = false;
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (!this.shouldReconnect || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldReconnect) {
        this.initSocket();
      }
    }, 2500);
  }

  disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this.onGazeData = null;
  }
}
