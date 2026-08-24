/**
 * Model normalisation.
 *
 * The source GLBs come from a generation pipeline that already fits each model
 * into a roughly unit box standing on y = 0 — but "roughly" is not good enough
 * for a viewer with anchored annotations. A pea is a 0.96-wide sphere, a rice
 * grain is 0.24 wide, and soybean's germinating model lies on its side at 0.61
 * tall. Without normalisation the camera framing and pedestal would be wrong
 * for half the library.
 *
 * This pass:
 *   1. measures the true bounding box after the scene graph's own transforms
 *   2. recentres the model horizontally and plants its base exactly on y = 0
 *   3. records the footprint so the pedestal can size itself
 *   4. computes a *presence scale* from the crop's real seed length, so a rice
 *      grain reads visibly smaller than a maize kernel instead of every seed
 *      being rendered the same size
 */
import * as THREE from 'three/webgpu';

export interface Normalized {
  /** Group that owns the recentred model. Rotate/scale this, not the GLB root. */
  holder: THREE.Group;
  /** Height of the gap between the pedestal and the specimen's base. */
  lift: number;
  /** Post-normalisation size. */
  size: THREE.Vector3;
  /** Largest horizontal extent — drives pedestal radius. */
  footprint: number;
  /** Radius of the bounding sphere, used for camera fitting. */
  radius: number;
  /** Height of the model, base at 0. */
  height: number;
  /** Relative display scale from real-world seed size. */
  presence: number;
}

/** The reference crop for relative sizing — maize, at 11 mm. */
const REFERENCE_LENGTH_MM = 11;

/**
 * How strongly real size differences show. At 1.0 a 7 mm rice grain would render
 * at 64% of a maize kernel, which is honest but makes small seeds hard to
 * inspect. 0.45 keeps the relationship legible without sacrificing usability.
 */
const PRESENCE_COMPRESSION = 0.45;

/**
 * Gap between the pedestal and the specimen, as a fraction of model height.
 *
 * A specimen resting flush on its plinth reads as one object; lifted clear of
 * it, the two read as a mounted specimen and its stand — which is what the
 * pedestal is for. It also stops the contact shadow from being hidden under the
 * silhouette, so the seed sits in the scene rather than being pasted onto it.
 */
const LIFT_FRACTION = 0.075;

export function presenceScale(lengthMm: number): number {
  const ratio = lengthMm / REFERENCE_LENGTH_MM;
  return THREE.MathUtils.lerp(1, ratio, PRESENCE_COMPRESSION);
}

export function normalize(root: THREE.Object3D, lengthMm: number): Normalized {
  root.updateWorldMatrix(true, true);

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  // Recentre on X/Z and lift the base clear of the pedestal. The model keeps its
  // own scale; presence scaling is applied to the holder, so both the lift and
  // the authored annotation coordinates scale with the specimen.
  const lift = size.y * LIFT_FRACTION;
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= box.min.y - lift;

  const holder = new THREE.Group();
  holder.name = 'seed-holder';
  holder.add(root);

  const presence = presenceScale(lengthMm);

  return {
    holder,
    lift,
    size,
    footprint: Math.max(size.x, size.z),
    radius: size.length() * 0.5,
    height: size.y,
    presence,
  };
}

/**
 * Converts a hotspot's authored coordinate into world space.
 *
 * Hotspots are authored against the model's own normalised space (x/z centred,
 * y = 0 at the base), which is exactly the space `normalize` establishes — so
 * this only has to account for the holder's transform.
 */
export function hotspotToWorld(
  holder: THREE.Object3D,
  local: readonly [number, number, number],
  out = new THREE.Vector3(),
) {
  out.set(local[0], local[1], local[2]);
  return holder.localToWorld(out);
}
