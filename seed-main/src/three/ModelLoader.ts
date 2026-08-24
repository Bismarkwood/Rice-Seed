/**
 * GLB loading.
 *
 * The optimised models are Draco-compressed geometry (KHR_draco_mesh_compression)
 * with WebP textures (EXT_texture_webp). Draco is attached eagerly because it is
 * what the pipeline actually emits, and its decoder runs in a worker pool — so
 * decoding a model never blocks the frame the user is looking at.
 *
 * The decoder is vendored into /draco rather than pulled from a CDN: it removes
 * a third-party round trip from the critical path, and the app keeps working
 * offline and behind restrictive networks.
 *
 * There is deliberately no KTX2 support. It would add ~585 kB of Basis
 * transcoder to the build for a format this pipeline does not produce — WebP
 * decodes natively and, at 1024², the GPU-memory advantage of a compressed
 * texture format does not pay for that download.
 */
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface LoadProgress {
  loaded: number;
  total: number;
  ratio: number;
}

export class ModelLoader {
  private loader = new GLTFLoader();
  private draco: DRACOLoader;
  private inflight = new Map<string, Promise<THREE.Object3D>>();
  /** URLs already fetched into the HTTP cache. */
  private prefetched = new Set<string>();

  constructor() {
    this.draco = new DRACOLoader().setDecoderPath('/draco/');
    // One worker per model in flight is plenty; more just costs memory.
    this.draco.setWorkerLimit(2);
    this.draco.preload();
    this.loader.setDRACOLoader(this.draco);

    // Meshopt costs nothing to attach and keeps older exports loadable.
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  /**
   * Loads a GLB, de-duplicating concurrent requests for the same URL. The
   * caller owns the returned scene root and is responsible for its disposal.
   */
  load(url: string, onProgress?: (p: LoadProgress) => void): Promise<THREE.Object3D> {
    const existing = this.inflight.get(url);
    if (existing) return existing;

    const promise = new Promise<THREE.Object3D>((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          gltf.scene.name = url;
          resolve(gltf.scene);
        },
        (event) => {
          if (!onProgress) return;
          const total = event.total || 0;
          onProgress({
            loaded: event.loaded,
            total,
            ratio: total > 0 ? event.loaded / total : 0,
          });
        },
        (error) => reject(error instanceof Error ? error : new Error(String(error))),
      );
    }).finally(() => this.inflight.delete(url));

    this.inflight.set(url, promise);
    return promise;
  }

  /** Warms the HTTP cache without touching the GPU. */
  prefetch(url: string) {
    if (this.inflight.has(url) || this.prefetched.has(url)) return;
    this.prefetched.add(url);
    fetch(url, { priority: 'low' } as RequestInit).catch(() => {
      this.prefetched.delete(url);
    });
  }

  dispose() {
    this.draco.dispose();
  }
}
