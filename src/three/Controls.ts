/**
 * Constrained orbit controls with inertia.
 *
 * Written rather than imported so the feel is exactly right for a specimen
 * viewer: pitch is clamped so the seed can never be flipped upside down, yaw is
 * free, drag has weight and coasts to a stop, and zoom is bounded so the camera
 * cannot clip through the model or lose it entirely. Pointer Events cover mouse,
 * pen and touch from a single path, and two-finger pinch maps to zoom.
 */
import * as THREE from 'three/webgpu';
import type { CameraManager, OrbitState } from './CameraManager';

const PITCH_MIN = -0.42;
const PITCH_MAX = 1.05;
/**
 * Damping while coasting after a release. Drag itself is applied 1:1 — a
 * specimen that lags behind the pointer feels broken, not smooth.
 */
const DAMPING = 0.24;
const INERTIA = 0.9;
/**
 * Radians of yaw per pixel dragged, at a reference stage width. A drag across
 * the stage turns the specimen a little over a full revolution, which is what
 * makes inspecting the far side feel like one gesture rather than four.
 */
const DRAG_TURNS_PER_WIDTH = 1.15;
/** Below this, rotation rate stops scaling down with the stage. */
const MIN_REFERENCE_WIDTH = 360;
/** Radians per arrow-key press. Shift multiplies it. */
const KEY_STEP = 0.22;
const KEY_STEP_FAST = 0.7;

export interface ControlsOptions {
  onInteract?: () => void;
  onChange?: () => void;
  /** Home key — the scene owns what "reset" means. */
  onResetRequest?: () => void;
}

export class Controls {
  /** Where the camera is being asked to go. */
  target: OrbitState = { yaw: 0, pitch: 0.12, zoom: 1, target: new THREE.Vector3() };
  /** Where it currently is — eased toward `target` each frame. */
  current: OrbitState = { yaw: 0, pitch: 0.12, zoom: 1, target: new THREE.Vector3() };

  autoRotate = false;
  autoRotateSpeed = 0.16;
  enabled = true;

  private dragging = false;
  private pointers = new Map<number, { x: number; y: number }>();
  private lastPinch = 0;
  private velocity = { yaw: 0, pitch: 0 };
  private detachFns: Array<() => void> = [];
  /** Set by input handlers; consumed by `update` to drive render-on-demand. */
  private moved = false;
  /** Suspends damping while a GSAP transition drives the camera directly. */
  private scripted = false;

  constructor(
    private element: HTMLElement,
    private cameras: CameraManager,
    private options: ControlsOptions = {},
  ) {
    this.attach();
  }

  private attach() {
    const el = this.element;
    el.style.touchAction = 'none';

    const onPointerDown = (event: PointerEvent) => {
      if (!this.enabled) return;
      // Ignore drags that begin on an annotation marker or a control button.
      if ((event.target as HTMLElement)?.closest('[data-viewer-ui]')) return;
      el.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.pointers.size === 1) {
        this.dragging = true;
        this.velocity.yaw = 0;
        this.velocity.pitch = 0;
        this.autoRotate = false;
        this.options.onInteract?.();
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!this.enabled) return;
      const previous = this.pointers.get(event.pointerId);
      if (!previous) return;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (this.pointers.size >= 2) {
        // Pinch: the change in finger separation drives zoom.
        const [a, b] = [...this.pointers.values()];
        const spread = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.lastPinch > 0) {
          const ratio = this.lastPinch / spread;
          this.target.zoom = this.cameras.clampZoom(this.target.zoom * ratio);
          this.current.zoom = this.target.zoom;
          this.moved = true;
        }
        this.lastPinch = spread;
        return;
      }

      if (!this.dragging) return;
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;

      // Rotation rate is normalised against stage width so the same gesture
      // travels the same angular distance on any screen size.
      const rate = (DRAG_TURNS_PER_WIDTH * Math.PI * 2)
        / Math.max(MIN_REFERENCE_WIDTH, el.clientWidth);
      // Vertical drag is deliberately gentler: pitch is clamped to a narrow
      // band, so matching the yaw rate would make it feel twitchy.
      const yaw = -dx * rate;
      const pitch = -dy * rate * 0.55;

      this.velocity.yaw = yaw;
      this.velocity.pitch = pitch;

      // Applied to both target and current: during a drag the specimen tracks
      // the pointer exactly, and damping only governs the coast afterwards.
      this.target.yaw += yaw;
      this.current.yaw += yaw;
      this.target.pitch = THREE.MathUtils.clamp(this.target.pitch + pitch, PITCH_MIN, PITCH_MAX);
      this.current.pitch = THREE.MathUtils.clamp(this.current.pitch + pitch, PITCH_MIN, PITCH_MAX);

      this.moved = true;
      this.options.onChange?.();
    };

    const onPointerUp = (event: PointerEvent) => {
      this.pointers.delete(event.pointerId);
      if (this.pointers.size < 2) this.lastPinch = 0;
      if (this.pointers.size === 0) this.dragging = false;
      if (el.hasPointerCapture?.(event.pointerId)) el.releasePointerCapture(event.pointerId);
    };

    const onWheel = (event: WheelEvent) => {
      if (!this.enabled) return;
      event.preventDefault();
      this.autoRotate = false;
      // Normalise across deltaMode variants (lines vs pixels vs pages).
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      const step = Math.sign(event.deltaY) * Math.min(0.16, Math.abs(event.deltaY * unit) * 0.0018);
      this.target.zoom = this.cameras.clampZoom(this.target.zoom * (1 + step));
      this.moved = true;
      this.options.onInteract?.();
    };

    /**
     * Keyboard orbit.
     *
     * Without this a keyboard user can tab to every marker and read it, but has
     * no way to *turn* the specimen — so occlusion, which hides markers on the
     * far side, withholds the tip cap and the hilum from them entirely. Arrow
     * keys orbit, +/− zoom, Home resets. Events are taken from the container, so
     * this works whether focus is on the stage itself or on one of its markers.
     */
    const onKeyDown = (event: KeyboardEvent) => {
      if (!this.enabled) return;
      const step = event.shiftKey ? KEY_STEP_FAST : KEY_STEP;
      let handled = true;

      switch (event.key) {
        case 'ArrowLeft': this.target.yaw -= step; break;
        case 'ArrowRight': this.target.yaw += step; break;
        case 'ArrowUp':
          this.target.pitch = THREE.MathUtils.clamp(this.target.pitch + step * 0.6, PITCH_MIN, PITCH_MAX);
          break;
        case 'ArrowDown':
          this.target.pitch = THREE.MathUtils.clamp(this.target.pitch - step * 0.6, PITCH_MIN, PITCH_MAX);
          break;
        case '+': case '=':
          this.target.zoom = this.cameras.clampZoom(this.target.zoom * 0.88);
          break;
        case '-': case '_':
          this.target.zoom = this.cameras.clampZoom(this.target.zoom * 1.14);
          break;
        case 'Home':
          this.options.onResetRequest?.();
          break;
        default:
          handled = false;
      }

      if (!handled) return;
      event.preventDefault();
      this.autoRotate = false;
      this.moved = true;
      this.options.onInteract?.();
    };

    el.addEventListener('keydown', onKeyDown);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('wheel', onWheel, { passive: false });

    this.detachFns = [
      () => el.removeEventListener('keydown', onKeyDown),
      () => el.removeEventListener('pointerdown', onPointerDown),
      () => el.removeEventListener('pointermove', onPointerMove),
      () => el.removeEventListener('pointerup', onPointerUp),
      () => el.removeEventListener('pointercancel', onPointerUp),
      () => el.removeEventListener('wheel', onWheel),
    ];
  }

  /** Snaps both current and target to a state — used when a model arrives. */
  reset(state: OrbitState, immediate = false) {
    this.target = { ...state, target: state.target.clone() };
    if (immediate) this.current = { ...state, target: state.target.clone() };
    this.velocity.yaw = 0;
    this.velocity.pitch = 0;
    this.moved = true;
  }

  /** Eases toward a state over the next frames without a hard jump. */
  goTo(state: Partial<Omit<OrbitState, 'target'>> & { target?: THREE.Vector3 }) {
    if (state.yaw !== undefined) this.target.yaw = state.yaw;
    if (state.pitch !== undefined) {
      this.target.pitch = THREE.MathUtils.clamp(state.pitch, PITCH_MIN, PITCH_MAX);
    }
    if (state.zoom !== undefined) this.target.zoom = this.cameras.clampZoom(state.zoom);
    if (state.target) this.target.target.copy(state.target);
    this.velocity.yaw = 0;
    this.velocity.pitch = 0;
    this.moved = true;
  }

  /** While scripted, GSAP owns `current` and damping is bypassed. */
  setScripted(value: boolean) {
    this.scripted = value;
    if (!value) this.target = { ...this.current, target: this.current.target.clone() };
  }

  nudgeZoom(factor: number) {
    this.target.zoom = this.cameras.clampZoom(this.target.zoom * factor);
    this.moved = true;
  }

  /**
   * Advances the camera. Returns whether anything actually changed, so the
   * render loop can stay idle when the specimen is at rest.
   */
  update(delta: number): boolean {
    if (this.scripted) {
      this.cameras.apply(this.current);
      return true;
    }

    if (this.autoRotate) {
      this.target.yaw += this.autoRotateSpeed * delta;
      this.moved = true;
    }

    if (!this.dragging) {
      // Coast: keep applying the last drag velocity as it decays.
      if (Math.abs(this.velocity.yaw) > 1e-5 || Math.abs(this.velocity.pitch) > 1e-5) {
        this.target.yaw += this.velocity.yaw;
        this.target.pitch = THREE.MathUtils.clamp(
          this.target.pitch + this.velocity.pitch, PITCH_MIN, PITCH_MAX,
        );
        this.velocity.yaw *= INERTIA;
        this.velocity.pitch *= INERTIA;
        this.moved = true;
      } else {
        this.velocity.yaw = 0;
        this.velocity.pitch = 0;
      }
    }

    // Frame-rate independent damping toward the target.
    const k = 1 - Math.pow(1 - DAMPING, delta * 60);
    const dyaw = (this.target.yaw - this.current.yaw) * k;
    const dpitch = (this.target.pitch - this.current.pitch) * k;
    const dzoom = (this.target.zoom - this.current.zoom) * k;
    const dtarget = this.target.target.distanceToSquared(this.current.target);

    this.current.yaw += dyaw;
    this.current.pitch += dpitch;
    this.current.zoom += dzoom;
    this.current.target.lerp(this.target.target, k);

    // Below these the movement is sub-pixel; treat the camera as settled.
    const settling = Math.abs(dyaw) > 1e-4 || Math.abs(dpitch) > 1e-4
      || Math.abs(dzoom) > 1e-4 || dtarget > 1e-8;

    const changed = this.moved || settling || this.dragging;
    this.moved = false;

    if (changed) this.cameras.apply(this.current);
    return changed;
  }

  dispose() {
    for (const fn of this.detachFns) fn();
    this.detachFns = [];
    this.pointers.clear();
  }
}
