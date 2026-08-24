/**
 * Renderer setup.
 *
 * WebGPURenderer is used unconditionally — not for WebGPU itself, but because
 * it is the node-based renderer, and the TSL material graph in tsl/seedShading
 * requires it. Where WebGPU is unavailable the same renderer falls back to its
 * WebGL2 backend and the identical node materials compile to GLSL.
 *
 * The canvas is transparent. The viewer's warm ivory ground is CSS, exactly as
 * specified in the design tokens, so the 3D layer only ever composites the
 * specimen, its pedestal and its contact shadow over that ground.
 */
import * as THREE from 'three/webgpu';
import type { QualitySettings } from './quality';

export interface RendererBundle {
  renderer: THREE.WebGPURenderer;
  backend: 'webgpu' | 'webgl';
}

export async function createRenderer(
  canvas: HTMLCanvasElement,
  quality: QualitySettings,
): Promise<RendererBundle> {
  const webgpuAvailable = typeof navigator !== 'undefined' && 'gpu' in navigator;

  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: quality.tier !== 'low',
    alpha: true,
    powerPreference: quality.tier === 'high' ? 'high-performance' : undefined,
    forceWebGL: !webgpuAvailable,
  });

  // Khronos PBR Neutral: it preserves hue and saturation through the highlight
  // roll-off, which matters when the whole point is that maize looks like maize.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  renderer.shadowMap.enabled = quality.shadows;
  // PCF rather than PCFSoft: the contact shadow under the specimen carries most
  // of the grounding, so the extra filter taps of the soft variant buy very
  // little for their cost.
  renderer.shadowMap.type = THREE.PCFShadowMap;

  renderer.setClearColor(0x000000, 0);

  await renderer.init();

  const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend
    ? 'webgpu' : 'webgl';

  return { renderer, backend };
}

/**
 * Sizes the drawing buffer, respecting the tier's pixel-ratio ceiling.
 *
 * `scale` is the adaptive trim SeedScene applies when measured frame cost says
 * the device cannot sustain full resolution. It never raises the ratio above the
 * tier ceiling — only below it.
 */
export function resizeRenderer(
  renderer: THREE.WebGPURenderer,
  width: number,
  height: number,
  quality: QualitySettings,
  scale = 1,
) {
  const ceiling = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
  renderer.setPixelRatio(Math.max(0.75, ceiling * scale));
  renderer.setSize(width, height, false);
}
