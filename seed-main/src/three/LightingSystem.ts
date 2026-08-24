/**
 * Botanical studio lighting rig.
 *
 * Four directional lights plus a warm ambient, matched to the environment probe
 * in StudioEnvironment.ts. The intent is a premium specimen photograph: one
 * dominant soft key, a warm fill that keeps shadow detail, a cool rim that lifts
 * the silhouette off the ivory ground, and a gentle top light for the crown.
 *
 * The rig also adapts per crop. Dark, glossy seeds (bean) need less key and more
 * rim to stay readable; pale translucent ones (rice) need less rim or they blow
 * out. `applyProfile` does that trim without changing the overall look.
 */
import * as THREE from 'three/webgpu';
import type { MaterialProfile } from '@/data/types';
import type { QualitySettings } from './quality';

export class LightingSystem {
  readonly group = new THREE.Group();

  /**
   * Calibrated against the studio photographs supplied with the seed artwork
   * (`seed` role in scripts/asset-map.mjs) — the same eight seeds, shot on a
   * high-key ground.
   *
   * What those references show, and what changed to match them: a single
   * dominant soft key from the **upper left**, not the upper right; a weak fill
   * opposite it; very little rim, since the seeds are shot against light rather
   * than separated from dark; and low ambient, because the saturation in a real
   * seed comes from contrast, and washing it with fill is what made the earlier
   * renders read pale.
   *
   * The intensities came from measuring both sets: the renders sat ~22/255
   * darker than the photographs while spanning only half their tonal range
   * (5th-to-95th percentile ~75 against ~146). The gap was contrast, not
   * exposure — so the key carries the correction and fill/ambient deliberately
   * stay where they are, to keep the shadow side of the seed dark.
   */
  private key = new THREE.DirectionalLight(0xfff6e8, 2.75);
  private fill = new THREE.DirectionalLight(0xffe9cf, 0.26);
  private rim = new THREE.DirectionalLight(0xdfe9f2, 0.42);
  private top = new THREE.DirectionalLight(0xfffdf7, 0.18);
  private ambient = new THREE.AmbientLight(0xf3ead8, 0.07);

  /** Base intensities, so per-crop trims are always relative to the rig. */
  private base = { key: 2.75, fill: 0.26, rim: 0.42, top: 0.18, ambient: 0.07 };

  constructor(quality: QualitySettings) {
    this.key.position.set(-2.3, 3.3, 3.0);
    this.fill.position.set(2.7, 0.7, 1.9);
    this.rim.position.set(1.1, 2.0, -3.2);
    this.top.position.set(0, 4.2, 0.2);

    this.key.castShadow = quality.shadows;
    const shadow = this.key.shadow;
    shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    shadow.camera.near = 0.5;
    shadow.camera.far = 12;
    shadow.camera.left = -1.2;
    shadow.camera.right = 1.2;
    shadow.camera.top = 1.2;
    shadow.camera.bottom = -1.2;
    // Slightly soft, slightly offset — a contact shadow, not a hard stencil.
    shadow.bias = -0.0008;
    shadow.normalBias = 0.022;
    shadow.radius = 3;

    this.group.add(this.key, this.fill, this.rim, this.top, this.ambient);
  }

  /** Trims the rig for one crop's surface character. */
  applyProfile(profile: MaterialProfile) {
    // Glossy, dark seeds: pull the key back a little and lean on the rim.
    const gloss = 1 - profile.roughness[0];
    // Translucent, pale seeds: ease the rim so the edge glow does not clip.
    const pale = profile.translucency;

    this.key.intensity = this.base.key * (1 - gloss * 0.16);
    this.fill.intensity = this.base.fill * (1 + gloss * 0.3);
    this.rim.intensity = this.base.rim * (1 + gloss * 0.35 - pale * 0.3);
    this.top.intensity = this.base.top * (1 + profile.fuzz * 0.5);
    this.ambient.intensity = this.base.ambient * (1 + pale * 0.25);
  }

  /** Called during a model transition so lighting shifts with the specimen. */
  setTransitionMix(t: number) {
    // t: 0 = settled, 1 = mid-transition. A brief cool, dimmer moment reads as
    // the specimen being moved under the microscope.
    const dip = 1 - t * 0.28;
    this.key.intensity = this.base.key * dip;
    this.rim.intensity = this.base.rim * (1 + t * 0.22);
  }

  setQuality(quality: QualitySettings) {
    this.key.castShadow = quality.shadows;
    this.key.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
  }

  dispose() {
    this.key.dispose();
    this.fill.dispose();
    this.rim.dispose();
    this.top.dispose();
  }
}
