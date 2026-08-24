/**
 * Camera framing.
 *
 * Every seed is fitted individually. A flat longitudinal section wants to sit
 * closer and face-on; a spherical pea wants distance and a three-quarter angle;
 * soybean's germinating model lies on its side and needs a lower orbit target.
 * All of that comes from the seed's own `framing` data plus the measured
 * bounding sphere — never from a single global camera setting.
 */
import * as THREE from 'three/webgpu';
import type { CameraFraming } from '@/data/types';
import type { Normalized } from './ModelNormalizer';

export interface OrbitState {
  yaw: number;
  pitch: number;
  /** Multiplier on the fitted distance. 1 = the framing's resting distance. */
  zoom: number;
  target: THREE.Vector3;
}

export class CameraManager {
  readonly camera: THREE.PerspectiveCamera;

  /** Distance at which the current model exactly fills the framed height. */
  private fitDistance = 3;
  private minZoom = 0.55;
  private maxZoom = 2.4;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(30, aspect, 0.02, 60);
    this.camera.position.set(0, 0.5, 3);
  }

  setAspect(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Computes the resting orbit state for a model. The fit accounts for both
   * vertical and horizontal framing, so a wide pea section is not cropped on a
   * narrow viewport.
   */
  fit(normalized: Normalized, framing: CameraFraming, aspect: number): OrbitState {
    const scale = normalized.presence;
    const height = normalized.height * scale;
    const width = normalized.footprint * scale;
    const lift = normalized.lift * scale;

    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    // The pedestal and the gap above it are part of what has to stay in frame.
    const framedHeight = height + lift * 2;
    // Distance needed to fit height, and to fit width given the aspect ratio.
    const forHeight = framedHeight / 2 / Math.tan(fov / 2);
    const forWidth = width / 2 / Math.tan(fov / 2) / Math.max(aspect, 0.35);

    // Margin around the specimen. This used to be much larger because two
    // columns of callout cards lived in it; now that annotations are markers
    // with a floating tooltip, the specimen can fill the stage the way the
    // reference design does.
    this.fitDistance = Math.max(forHeight, forWidth) * 1.58;

    return {
      yaw: framing.yaw,
      pitch: framing.pitch,
      zoom: framing.zoom,
      target: new THREE.Vector3(0, lift + height * framing.targetY, 0),
    };
  }

  /** Writes an orbit state onto the camera. */
  apply(state: OrbitState) {
    const distance = this.fitDistance * state.zoom;
    const cp = Math.cos(state.pitch);
    this.camera.position.set(
      state.target.x + Math.sin(state.yaw) * cp * distance,
      state.target.y + Math.sin(state.pitch) * distance,
      state.target.z + Math.cos(state.yaw) * cp * distance,
    );
    this.camera.lookAt(state.target);

    // Keep the near plane tight to the subject for good depth precision, which
    // the annotation occlusion test depends on.
    this.camera.near = Math.max(0.02, distance * 0.05);
    this.camera.far = distance * 6 + 10;
    this.camera.updateProjectionMatrix();
  }

  clampZoom(zoom: number) {
    return THREE.MathUtils.clamp(zoom, this.minZoom, this.maxZoom);
  }

  /** Distance from the camera to a world point — used for marker depth sorting. */
  distanceTo(point: THREE.Vector3) {
    return this.camera.position.distanceTo(point);
  }

  get distance() {
    return this.fitDistance;
  }
}
