/**
 * The circular specimen pedestal.
 *
 * In the reference design the seed sits on a warm ivory disc with a soft
 * bevelled edge and a tight contact shadow — a physical museum display stand.
 * It is built here as a bevelled cylinder plus a separately-faded radial
 * gradient shadow, so the contact shadow reads correctly even when real shadow
 * mapping is disabled on low-tier devices.
 */
import * as THREE from 'three/webgpu';

function contactShadowTexture(): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(74, 62, 34, 0.42)');
  g.addColorStop(0.42, 'rgba(74, 62, 34, 0.18)');
  g.addColorStop(0.72, 'rgba(74, 62, 34, 0.05)');
  g.addColorStop(1, 'rgba(74, 62, 34, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Pedestal {
  readonly group = new THREE.Group();

  private disc: THREE.Mesh;
  private shadow: THREE.Mesh;
  private discMaterial: THREE.MeshPhysicalNodeMaterial;
  private shadowMaterial: THREE.MeshBasicMaterial;
  private shadowTexture: THREE.Texture;

  constructor(receiveShadow: boolean) {
    // A shallow cylinder with a generous bevel. 64 radial segments keeps the
    // silhouette clean at the sizes the viewer shows it.
    const geometry = new THREE.CylinderGeometry(1, 0.988, 0.052, 72, 1, false);
    this.discMaterial = new THREE.MeshPhysicalNodeMaterial({
      color: new THREE.Color('#f0e8d6'),
      roughness: 0.62,
      metalness: 0,
      sheen: 0.18,
      sheenColor: new THREE.Color('#fffaf0'),
      sheenRoughness: 0.7,
    });
    this.disc = new THREE.Mesh(geometry, this.discMaterial);
    this.disc.position.y = -0.026;
    this.disc.receiveShadow = receiveShadow;

    this.shadowTexture = contactShadowTexture();
    this.shadowMaterial = new THREE.MeshBasicMaterial({
      map: this.shadowTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.shadowMaterial);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.0025;
    this.shadow.renderOrder = 1;

    this.group.add(this.disc, this.shadow);
  }

  /**
   * The stand adapts to the specimen: a wide bean needs a wider disc than a
   * slender rice grain, but the proportion of disc to seed stays constant.
   *
   * `lift` is the gap between plinth and specimen. A shadow cast across a gap is
   * broader and weaker than a contact shadow, so it widens and fades with it.
   */
  fitTo(footprint: number, lift = 0) {
    // Calibrated against the reference design: the stand reads as a display
    // plinth only when it is a little wider than the specimen, not a platter.
    const radius = THREE.MathUtils.clamp(footprint * 0.58 + 0.05, 0.3, 0.92);
    this.disc.scale.set(radius, 1, radius);

    const spread = 1 + THREE.MathUtils.clamp(lift * 2.4, 0, 0.5);
    this.shadow.scale.set(radius * 2.15 * spread, radius * 2.15 * spread, 1);
    this.baseShadowOpacity = THREE.MathUtils.clamp(1 - lift * 1.6, 0.55, 1);
    this.setShadowOpacity(1);
  }

  /** Shows or hides the whole stand, including its shadow. */
  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  /** Opacity the shadow settles at once the specimen is at rest. */
  private baseShadowOpacity = 1;

  setShadowOpacity(value: number) {
    this.shadowMaterial.opacity = value * this.baseShadowOpacity;
  }

  setReceiveShadow(value: boolean) {
    this.disc.receiveShadow = value;
  }

  dispose() {
    this.disc.geometry.dispose();
    this.discMaterial.dispose();
    this.shadow.geometry.dispose();
    this.shadowMaterial.dispose();
    this.shadowTexture.dispose();
  }
}
