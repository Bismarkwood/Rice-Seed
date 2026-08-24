import { useEffect, useRef, useState } from 'react';
import type { SeedScene, TransitionKind } from '@/three/SeedScene';
import { getSeed, getView } from '@/data';
import { useAtlas } from '@/state/useAtlas';

export interface SceneStatus {
  ready: boolean;
  backend: string;
  tier: string;
  error: string | null;
}

/**
 * Owns the SeedScene instance for the lifetime of the viewer.
 *
 * React drives *what* is on stage; the scene owns *how* it gets there. The two
 * are kept apart deliberately: the render loop, the GSAP transitions and the
 * annotation projection all run outside React so they never trigger a re-render.
 */
export function useSeedScene() {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SeedScene | null>(null);
  const [status, setStatus] = useState<SceneStatus>({
    ready: false, backend: '', tier: '', error: null,
  });

  const seedId = useAtlas((s) => s.seedId);
  const viewId = useAtlas((s) => s.viewId);
  const setLoading = useAtlas((s) => s.setLoading);
  const isAutoRotate = useAtlas((s) => s.isAutoRotate);
  const labelsVisible = useAtlas((s) => s.labelsVisible);
  const standVisible = useAtlas((s) => s.standVisible);

  /** Tracks whether this is the very first model, or a model/seed change. */
  const previous = useRef<{ seedId: string; viewId: string } | null>(null);

  // ---- Create once -------------------------------------------------------
  //
  // The renderer is imported dynamically. three's WebGPU build is ~1 MB of
  // JavaScript, and parsing it up front delays first paint of the entire page —
  // the library, the information panel and the seed-science cards are all plain
  // DOM and have no reason to wait for it. The loading state covers the gap.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let scene: SeedScene | null = null;

    void (async () => {
      const { SeedScene: Scene } = await import('@/three/SeedScene');
      if (cancelled) return;

      scene = new Scene(container, {
        onLoadStart: (kind) => setLoading({ active: true, ratio: 0, kind }),
        onLoadProgress: (ratio) => setLoading({ ratio }),
        onLoadEnd: () => setLoading({ active: false, ratio: 1 }),
        onLoadError: (error) => {
          setLoading({ active: false });
          setStatus((s) => ({ ...s, error: error.message }));
        },
        onReady: ({ backend, tier }) => setStatus({ ready: true, backend, tier, error: null }),
        onDeviceLost: () => {
          setLoading({ active: false });
          setStatus((s) => ({
            ...s,
            error: 'The graphics device was lost. Reload to restart the viewer.',
          }));
        },
        onInteract: () => useAtlas.setState({ isAutoRotate: false }),
      });
      sceneRef.current = scene;

      const rect = container.getBoundingClientRect();
      try {
        await scene.init(Math.max(1, rect.width), Math.max(1, rect.height));
      } catch (error) {
        setStatus((s) => ({ ...s, error: (error as Error).message }));
      }
    })();

    return () => {
      cancelled = true;
      scene?.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Track container size ---------------------------------------------
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width < 1 || height < 1) return;
      sceneRef.current?.resize(width, height);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // ---- Skip frames when off-screen or backgrounded ----------------------
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let offScreen = false;
    let hidden = document.visibilityState === 'hidden';
    const apply = () => sceneRef.current?.setPaused(offScreen || hidden);

    const observer = new IntersectionObserver(
      ([entry]) => { offScreen = !entry.isIntersecting; apply(); },
      { rootMargin: '120px' },
    );
    observer.observe(container);

    const onVisibility = () => { hidden = document.visibilityState === 'hidden'; apply(); };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // ---- Put the requested specimen on stage ------------------------------
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !status.ready) return;

    const seed = getSeed(seedId);
    const view = getView(seed, viewId);

    let kind: TransitionKind = 'initial';
    if (previous.current) {
      kind = previous.current.seedId === seedId ? 'model' : 'seed';
    }
    previous.current = { seedId, viewId };

    void scene.show(seed, view, kind);
  }, [seedId, viewId, status.ready]);

  // ---- Mirror viewer toggles -------------------------------------------
  useEffect(() => { sceneRef.current?.setAutoRotate(isAutoRotate); }, [isAutoRotate]);
  useEffect(() => { sceneRef.current?.setLabelsVisible(labelsVisible); }, [labelsVisible]);
  useEffect(() => { sceneRef.current?.setPedestalVisible(standVisible); }, [standVisible, status.ready]);

  return { containerRef, sceneRef, status };
}
