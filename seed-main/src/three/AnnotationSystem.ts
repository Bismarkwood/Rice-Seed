/**
 * Anatomical annotation layer.
 *
 * The models are single-mesh with baked anatomy, so annotations cannot target
 * named sub-objects. Instead every structure is authored as a coordinate in the
 * model's own normalised space (read off calibrated orthographic renders of each
 * GLB), and this system projects those points to screen space each frame, decides
 * whether each one faces the viewer, and positions a single shared tooltip
 * beside whichever marker is active.
 *
 * Two things matter for performance here, because this runs in the render loop:
 *
 *   - **No per-frame raycasting.** The first implementation cast a ray per
 *     marker per frame to test occlusion — five linear scans over a 70 k-triangle
 *     mesh, every frame, on the main thread. It was the single largest cost in
 *     the viewer and it made dragging feel heavy. The surface normal at each
 *     hotspot is now resolved once at load, and facing is a dot product.
 *   - **No layout reads.** Positions are written straight to transforms. Nothing
 *     in the loop measures an element, so nothing forces synchronous layout.
 */
import * as THREE from 'three/webgpu';
import type { Hotspot } from '@/data/types';

export interface AnnotationElements {
  marker: HTMLElement;
}

interface Slot {
  hotspot: Hotspot;
  elements: AnnotationElements;
  /** Authored position, corrected onto the specimen's visible surface. */
  local: THREE.Vector3;
  /** Outward surface normal at that point, in the holder's local space. */
  normal: THREE.Vector3;
  /**
   * Segmented tissue label of the surface this marker sits on, or −1 if the
   * model carries no `_TISSUE` attribute.
   */
  tissue: number;
  world: THREE.Vector3;
  screen: THREE.Vector2;
  /** 0 = facing away from the viewer, 1 = squarely toward it. */
  exposure: number;
  behind: boolean;
}

/** Facing range over which a marker fades out as it turns away. */
const FACE_MIN = -0.04;
const FACE_MAX = 0.32;
/** How far off the surface a marker sits, in model units. */
const SURFACE_OFFSET = 0.004;
/**
 * Offsets tried when the straight-down ray misses the mesh entirely.
 *
 * Thin structures — a coleoptile, a seminal root — are narrow enough that an
 * authored coordinate can sit beside the geometry rather than in front of it. An
 * audit of all 104 hotspots found 12 in exactly that position, all on
 * germinating models, and every one of them kept its authored depth and floated
 * off the surface. Widening the search a little finds the structure.
 */
const SEARCH_RING = [0.012, 0.026, 0.045, 0.07, 0.1];
const SEARCH_STEPS = 8;

export class AnnotationSystem {
  private slots = new Map<string, Slot>();
  private holder: THREE.Object3D | null = null;
  private raycaster = new THREE.Raycaster();
  private targets: THREE.Object3D[] = [];

  /** Marker the pointer is over, if any. */
  hovered: string | null = null;
  /** Marker the user has clicked to keep open. */
  selected: string | null = null;
  visible = true;
  /** Suppressed during model/seed transitions. */
  private suppressed = false;

  /** The single shared tooltip, positioned beside the active marker. */
  private tooltip: HTMLElement | null = null;
  private tooltipSize = { width: 210, height: 84 };

  private width = 1;
  private height = 1;

  // Scratch objects, so the loop allocates nothing.
  private tmpNormal = new THREE.Vector3();
  private tmpView = new THREE.Vector3();
  private tmpProjected = new THREE.Vector3();
  private holderQuaternion = new THREE.Quaternion();

  setViewport(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  setTooltip(element: HTMLElement | null) {
    this.tooltip = element;
  }

  /**
   * Records the tooltip's rendered size. Called by the layer when the active
   * hotspot changes — measuring here rather than in the loop keeps layout reads
   * out of the frame.
   */
  setTooltipSize(width: number, height: number) {
    this.tooltipSize = { width, height };
  }

  setModel(holder: THREE.Object3D | null, meshes: THREE.Object3D[]) {
    this.holder = holder;
    this.targets = meshes;
    this.refresh();
  }

  /**
   * Re-welds every marker to the surface.
   *
   * Called whenever the model changes and again once its entry transition has
   * settled. Cheap — one ray per marker, once — and it removes any dependence on
   * exactly when the scene graph's matrices happened to be current.
   */
  refresh() {
    for (const slot of this.slots.values()) this.resolveSurface(slot);
  }

  register(hotspot: Hotspot, elements: AnnotationElements) {
    const slot: Slot = {
      hotspot,
      elements,
      local: new THREE.Vector3(...hotspot.position),
      normal: new THREE.Vector3(0, 0, 1),
      tissue: -1,
      world: new THREE.Vector3(),
      screen: new THREE.Vector2(),
      exposure: 1,
      behind: false,
    };
    this.resolveSurface(slot);
    this.slots.set(hotspot.id, slot);
  }

  unregister(id: string) {
    this.slots.delete(id);
  }

  clear() {
    this.slots.clear();
  }

  setSuppressed(value: boolean) {
    this.suppressed = value;
  }

  screenPositionOf(id: string) {
    const slot = this.slots.get(id);
    return slot ? { x: slot.screen.x, y: slot.screen.y, exposure: slot.exposure } : null;
  }

  /**
   * Welds a hotspot to the specimen's surface — once, at load.
   *
   * Positions are authored by eye against a calibrated front elevation of each
   * GLB, which gives an exact x and y but only an estimated z. A single ray down
   * the resting view axis finds the surface, and the marker is placed at that
   * intersection, nudged out along the face normal by a hair so it is never
   * coplanar with the geometry.
   *
   * Placing it at the true intersection rather than at the authored depth is
   * what makes the marker read as *on* the specimen from every angle: it sits on
   * the surface, and the same face normal drives the facing test every frame
   * afterwards.
   */
  private resolveSurface(slot: Slot) {
    const [x, y, z] = slot.hotspot.position;
    slot.local.set(x, y, z);
    slot.normal.set(0, 0, 1);
    slot.tissue = -1;
    if (!this.holder || this.targets.length === 0) return;

    // The ray is built in world space and tested against world-space geometry,
    // so both have to be derived from the *same* matrices. The holder is
    // transformed by the entry transition right around the time this runs, and
    // Raycaster does not refresh matrices itself — so without this the ray and
    // the mesh could be a frame apart. The marker then lands slightly off the
    // surface, and an off-surface point visibly parallaxes across the specimen
    // as the camera orbits, which is exactly what "the hotspots move" looks like.
    this.holder.updateWorldMatrix(true, true);

    const origin = new THREE.Vector3(x, y, 4);
    this.holder.localToWorld(origin);
    const through = new THREE.Vector3(x, y, 0);
    this.holder.localToWorld(through);

    const direction = through.sub(origin).normalize();
    this.raycaster.near = 0;
    this.raycaster.far = 12;

    const castAt = (dx: number, dy: number) => {
      const from = new THREE.Vector3(x + dx, y + dy, 4);
      this.holder!.localToWorld(from);
      this.raycaster.set(from, direction);
      const found = this.raycaster.intersectObjects(this.targets, true);
      return found.length ? found[0] : null;
    };

    let hit = castAt(0, 0);
    if (!hit) {
      // Spiral outward until the structure is found, keeping the
      // nearest-the-viewer semantics of the original cast.
      outer: for (const radius of SEARCH_RING) {
        for (let step = 0; step < SEARCH_STEPS; step++) {
          const angle = (step / SEARCH_STEPS) * Math.PI * 2;
          hit = castAt(Math.cos(angle) * radius, Math.sin(angle) * radius);
          if (hit) break outer;
        }
      }
    }
    if (!hit) return;

    if (hit.face) {
      const worldNormal = hit.face.normal.clone()
        .applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld))
        .normalize();
      const inverse = this.holder.getWorldQuaternion(new THREE.Quaternion()).invert();
      slot.normal.copy(worldNormal.applyQuaternion(inverse)).normalize();
      // A degenerate normal is worse than no normal; fall back to facing front.
      if (!Number.isFinite(slot.normal.x) || slot.normal.lengthSq() < 0.5) {
        slot.normal.set(0, 0, 1);
      }
    }

    slot.local.copy(this.holder.worldToLocal(hit.point.clone()))
      .addScaledVector(slot.normal, SURFACE_OFFSET);

    // The tissue this structure belongs to, read straight off the triangle the
    // ray hit. Majority of the three corners, so a marker that lands on a
    // boundary vertex still resolves to the region it is inside.
    const geometry = (hit.object as THREE.Mesh).geometry;
    const labels = geometry?.getAttribute('_tissue');
    if (labels && hit.face) {
      const votes = new Map<number, number>();
      for (const corner of [hit.face.a, hit.face.b, hit.face.c]) {
        const id = Math.round(labels.getX(corner));
        votes.set(id, (votes.get(id) ?? 0) + 1);
      }
      let bestId = -1, bestCount = 0;
      for (const [id, count] of votes) if (count > bestCount) { bestCount = count; bestId = id; }
      slot.tissue = bestId;
    }
  }

  /** Segmented tissue label for a marker, or −1 when unavailable. */
  tissueOf(id: string): number {
    return this.slots.get(id)?.tissue ?? -1;
  }

  /**
   * Whether this marker's tissue label is its alone in the current view.
   *
   * Colour clustering finds tissues, not the structures we label. Several
   * structures can legitimately share one — a pericarp point that resolves into
   * the cut face beside it, or an embryonic axis and the radicle at its tip. An
   * audit found sibling collisions in most views. Where a label is shared, the
   * crisp highlight would light the same region for two different names, which
   * is worse than no selection at all, so those markers keep the spatial
   * falloff.
   */
  tissueIsUnique(id: string): boolean {
    const slot = this.slots.get(id);
    if (!slot || slot.tissue < 0) return false;
    for (const other of this.slots.values()) {
      if (other !== slot && other.tissue === slot.tissue) return false;
    }
    return true;
  }

  /** Called once per frame, after the camera has been updated. */
  update(camera: THREE.PerspectiveCamera) {
    if (!this.holder || this.slots.size === 0) return;

    const active = this.selected ?? this.hovered;
    const showAll = this.visible && !this.suppressed;
    this.holder.getWorldQuaternion(this.holderQuaternion);

    let activeSlot: Slot | null = null;

    for (const slot of this.slots.values()) {
      slot.world.copy(slot.local);
      this.holder.localToWorld(slot.world);

      this.tmpProjected.copy(slot.world).project(camera);
      slot.screen.set(
        (this.tmpProjected.x * 0.5 + 0.5) * this.width,
        (-this.tmpProjected.y * 0.5 + 0.5) * this.height,
      );
      slot.behind = this.tmpProjected.z > 1;

      // Facing test: the surface normal against the direction to the camera.
      this.tmpNormal.copy(slot.normal).applyQuaternion(this.holderQuaternion);
      this.tmpView.copy(camera.position).sub(slot.world).normalize();
      const facing = this.tmpNormal.dot(this.tmpView);
      slot.exposure = THREE.MathUtils.smoothstep(facing, FACE_MIN, FACE_MAX);

      const isActive = active === slot.hotspot.id;
      if (isActive) activeSlot = slot;

      // A marker turned away fades rather than vanishing, so the anatomy stays
      // orientable while the specimen is being rotated.
      const alpha = showAll
        ? (slot.behind ? 0 : THREE.MathUtils.lerp(0.14, 1, slot.exposure))
        : 0;
      // Constant size unless active. Scaling with facing made the markers read
      // as floating UI drifting over the specimen rather than points fixed to
      // its surface; opacity alone now carries the facing response.
      const scale = isActive ? 1.3 : 1;

      const marker = slot.elements.marker;
      marker.style.transform =
        `translate3d(${slot.screen.x.toFixed(1)}px, ${slot.screen.y.toFixed(1)}px, 0) ` +
        `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      marker.style.opacity = alpha.toFixed(3);
      marker.style.pointerEvents = alpha > 0.32 ? 'auto' : 'none';
      marker.dataset.active = isActive ? 'true' : 'false';
    }

    this.placeTooltip(activeSlot);
  }

  /**
   * Puts the tooltip beside its marker, flipping and clamping so it stays inside
   * the stage. Preference is above-right, which keeps it clear of the pointer.
   */
  private placeTooltip(slot: Slot | null) {
    const tooltip = this.tooltip;
    if (!tooltip) return;

    if (!slot || slot.behind || slot.exposure < 0.12 || this.suppressed || !this.visible) {
      tooltip.style.opacity = '0';
      tooltip.style.pointerEvents = 'none';
      return;
    }

    const { width, height } = this.tooltipSize;
    const gap = 16;
    const margin = 10;

    // Flip to the left when there is not enough room on the right.
    const flipX = slot.screen.x + gap + width > this.width - margin;
    let x = flipX ? slot.screen.x - gap - width : slot.screen.x + gap;
    // Prefer sitting slightly above the marker's vertical centre.
    let y = slot.screen.y - height * 0.62;

    x = THREE.MathUtils.clamp(x, margin, Math.max(margin, this.width - margin - width));
    y = THREE.MathUtils.clamp(y, margin, Math.max(margin, this.height - margin - height));

    tooltip.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    tooltip.style.opacity = '1';
    tooltip.style.pointerEvents = 'auto';
    tooltip.dataset.flipped = flipX ? 'true' : 'false';
  }
}
