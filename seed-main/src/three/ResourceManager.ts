/**
 * GPU resource ownership.
 *
 * Each optimised model still uploads roughly 45 MB of texture memory (a 2048²
 * basecolour plus a 2048² normal map) and ~140 k triangles. Keeping all 24
 * resident would exhaust GPU memory on any mobile device, so models are cached
 * with a strict LRU bound and everything outside it is disposed for real —
 * geometries, textures and materials alike.
 */
import * as THREE from 'three/webgpu';

export interface CacheEntry {
  key: string;
  root: THREE.Object3D;
  textures: Set<THREE.Texture>;
  lastUsed: number;
}

export class ResourceManager {
  private cache = new Map<string, CacheEntry>();
  private clock = 0;

  /**
   * `onEvict` lets the owner drop any parallel bookkeeping (prepared materials,
   * measured bounds) for a model at the moment its GPU resources are freed.
   */
  constructor(private capacity: number, private onEvict?: (key: string) => void) {}

  setCapacity(capacity: number) {
    this.capacity = Math.max(1, capacity);
    this.evict();
  }

  get(key: string): THREE.Object3D | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    entry.lastUsed = ++this.clock;
    return entry.root;
  }

  has(key: string) {
    return this.cache.has(key);
  }

  put(key: string, root: THREE.Object3D, textures: Iterable<THREE.Texture>) {
    this.cache.set(key, { key, root, textures: new Set(textures), lastUsed: ++this.clock });
    this.evict();
  }

  /** Marks an entry as recently used without touching the scene graph. */
  touch(key: string) {
    const entry = this.cache.get(key);
    if (entry) entry.lastUsed = ++this.clock;
  }

  /** Keys that must never be evicted — typically the currently visible model. */
  private pinned = new Set<string>();

  pin(key: string) {
    this.pinned.clear();
    this.pinned.add(key);
  }

  private evict() {
    if (this.cache.size <= this.capacity) return;
    const candidates = [...this.cache.values()]
      .filter((e) => !this.pinned.has(e.key))
      .sort((a, b) => a.lastUsed - b.lastUsed);

    while (this.cache.size > this.capacity && candidates.length) {
      const victim = candidates.shift()!;
      this.disposeEntry(victim);
      this.cache.delete(victim.key);
      this.onEvict?.(victim.key);
    }
  }

  private disposeEntry(entry: CacheEntry) {
    entry.root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[];
      for (const m of Array.isArray(material) ? material : [material]) m?.dispose();
    });
    for (const texture of entry.textures) texture.dispose();
    entry.root.parent?.remove(entry.root);
  }

  /** Frees everything. Called when the viewer unmounts. */
  disposeAll() {
    for (const entry of this.cache.values()) {
      this.disposeEntry(entry);
      this.onEvict?.(entry.key);
    }
    this.cache.clear();
    this.pinned.clear();
  }

  get size() {
    return this.cache.size;
  }
}
