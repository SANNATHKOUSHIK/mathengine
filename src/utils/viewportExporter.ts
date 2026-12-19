import type * as THREE from 'three';

export interface ViewportRenderBridge {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
}

let activeBridge: ViewportRenderBridge | null = null;
let activeRecorder: MediaRecorder | null = null;
let recordedChunks: Blob[] = [];

export function registerViewportBridge(bridge: ViewportRenderBridge | null): void {
  activeBridge = bridge;
}

/**
 * Exports a crisp PNG snapshot at 1x or 2x pixel ratio by forcing an immediate
 * synchronous gl.render(scene, camera) without keeping preserveDrawingBuffer on.
 */
export function exportViewportPng(scaleMultiplier: 1 | 2 = 1): boolean {
  if (!activeBridge) return false;
  const { gl, scene, camera } = activeBridge;

  const originalDpr = gl.getPixelRatio();
  try {
    if (scaleMultiplier !== 1) {
      gl.setPixelRatio(Math.min(4, originalDpr * scaleMultiplier));
    }
    gl.render(scene, camera);
    const dataUrl = gl.domElement.toDataURL('image/png');

    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `stemcad-${scaleMultiplier}x-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } finally {
    if (scaleMultiplier !== 1) {
      gl.setPixelRatio(originalDpr);
      gl.render(scene, camera);
    }
  }
}

function pickSupportedMimeType(): string {
  const candidates = [
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function startViewportRecording(onStopped?: () => void): boolean {
  if (!activeBridge || activeRecorder) return false;
  const { gl } = activeBridge;

  if (typeof gl.domElement.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    return false;
  }

  const stream = gl.domElement.captureStream(60);
  const mimeType = pickSupportedMimeType();
  const options: MediaRecorderOptions = mimeType
    ? { mimeType, videoBitsPerSecond: 6_000_000 }
    : { videoBitsPerSecond: 6_000_000 };

  const recorder = new MediaRecorder(stream, options);
  recordedChunks = [];

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      recordedChunks.push(event.data);
    }
  };

  recorder.onstop = () => {
    const resolvedType = recorder.mimeType || mimeType || 'video/webm';
    const ext = resolvedType.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(recordedChunks, { type: resolvedType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `stemcad-recording-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);

    stream.getTracks().forEach((t) => t.stop());
    activeRecorder = null;
    recordedChunks = [];
    onStopped?.();
  };

  activeRecorder = recorder;
  recorder.start(250);
  return true;
}

export function stopViewportRecording(): void {
  if (activeRecorder && activeRecorder.state !== 'inactive') {
    activeRecorder.stop();
  }
}
