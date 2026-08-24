/**
 * Application state.
 *
 * Deliberately small. Everything derivable from the seed data is derived at the
 * point of use rather than mirrored here — the store holds only what the user
 * has actually chosen or opened.
 */
import { create } from 'zustand';
import type { CardId, SeedId, ViewId } from '@/data/types';
import { DEFAULT_SEED_ID, DEFAULT_VIEW_ID, getSeed } from '@/data';

export type TransitionKind = 'initial' | 'model' | 'seed';

/**
 * Identify-the-structure practice.
 *
 * The multiple-choice quiz asks anatomy questions with four words to pick from.
 * For anatomy the natural test is pointing — so this mode hides the labels, names
 * a structure, and asks the reader to click it on the specimen. Getting it wrong
 * teaches something a wrong word does not: where you thought it was.
 */
export interface PracticeState {
  active: boolean;
  /** Hotspot ids in the order they will be asked. */
  order: string[];
  index: number;
  /** `feedback` reveals the answer before moving on. */
  phase: 'asking' | 'feedback' | 'done';
  /** What the reader clicked for the current question, if anything. */
  picked: string | null;
  correct: number;
}

const IDLE_PRACTICE: PracticeState = {
  active: false, order: [], index: 0, phase: 'asking', picked: null, correct: 0,
};

/** Fisher–Yates, so the same five structures are not asked in map order. */
function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface LoadingState {
  active: boolean;
  ratio: number;
  kind: TransitionKind;
}

interface AtlasState {
  seedId: SeedId;
  viewId: ViewId;

  /** Marker the user has clicked open. */
  selectedHotspot: string | null;
  /** Marker under the pointer or keyboard focus. */
  hoveredHotspot: string | null;

  isSearchOpen: boolean;
  isMenuOpen: boolean;
  isLibraryOpen: boolean;
  isLessonOpen: boolean;
  isQuizOpen: boolean;
  /** Which seed-science card is expanded, if any. */
  openCard: CardId | null;
  /** Lesson section to open at, by heading. Cleared once consumed. */
  lessonAt: string | null;

  /** Whether "Where it grows" shows the globe or the flat map. */
  geoView: 'globe' | 'map';

  isAutoRotate: boolean;
  labelsVisible: boolean;
  tipVisible: boolean;
  /** The specimen stand under the seed. */
  standVisible: boolean;

  loading: LoadingState;
  favourites: SeedId[];
  practice: PracticeState;

  selectSeed: (id: SeedId) => void;
  selectView: (id: ViewId) => void;
  setSelectedHotspot: (id: string | null) => void;
  setHoveredHotspot: (id: string | null) => void;

  setSearchOpen: (open: boolean) => void;
  setMenuOpen: (open: boolean) => void;
  setLibraryOpen: (open: boolean) => void;
  setLessonOpen: (open: boolean, atHeading?: string) => void;
  setQuizOpen: (open: boolean) => void;
  setOpenCard: (card: CardId | null) => void;

  setGeoView: (view: 'globe' | 'map') => void;

  toggleAutoRotate: () => void;
  toggleLabels: () => void;
  toggleTip: () => void;
  toggleStand: () => void;

  setLoading: (loading: Partial<LoadingState>) => void;
  toggleFavourite: (id: SeedId) => void;

  startPractice: (hotspotIds: string[]) => void;
  answerPractice: (hotspotId: string) => void;
  advancePractice: () => void;
  endPractice: () => void;
}

export const useAtlas = create<AtlasState>((set, get) => ({
  seedId: DEFAULT_SEED_ID,
  viewId: DEFAULT_VIEW_ID,

  selectedHotspot: null,
  hoveredHotspot: null,

  isSearchOpen: false,
  isMenuOpen: false,
  isLibraryOpen: false,
  isLessonOpen: false,
  isQuizOpen: false,
  openCard: null,
  lessonAt: null,

  geoView: 'globe',

  isAutoRotate: false,
  labelsVisible: true,
  tipVisible: true,
  standVisible: true,

  loading: { active: true, ratio: 0, kind: 'initial' },
  favourites: ['maize'],
  practice: IDLE_PRACTICE,

  selectSeed: (id) => {
    if (get().seedId === id) return;
    const seed = getSeed(id);
    // Hold the same educational state across seeds where it exists, so a user
    // comparing sections does not get thrown back to the whole-seed view.
    const keep = seed.views.some((v) => v.id === get().viewId);
    set({
      seedId: id,
      viewId: keep ? get().viewId : seed.views[0].id,
      selectedHotspot: null,
      hoveredHotspot: null,
      isLibraryOpen: false,
      isSearchOpen: false,
      openCard: null,
      // The questions belong to the structures on screen.
      practice: IDLE_PRACTICE,
    });
  },

  selectView: (id) => {
    if (get().viewId === id) return;
    set({ viewId: id, selectedHotspot: null, hoveredHotspot: null, practice: IDLE_PRACTICE });
  },

  setSelectedHotspot: (id) => set({ selectedHotspot: id }),
  setHoveredHotspot: (id) => set({ hoveredHotspot: id }),

  setSearchOpen: (open) => set({ isSearchOpen: open, isMenuOpen: false }),
  setMenuOpen: (open) => set({ isMenuOpen: open, isSearchOpen: false }),
  setLibraryOpen: (open) => set({ isLibraryOpen: open }),
  setLessonOpen: (open, atHeading) => set({
    isLessonOpen: open,
    isQuizOpen: false,
    openCard: null,
    lessonAt: open ? (atHeading ?? null) : null,
  }),
  setQuizOpen: (open) => set({ isQuizOpen: open, isLessonOpen: false, openCard: null }),
  setOpenCard: (card) => set({ openCard: card }),

  setGeoView: (view) => set({ geoView: view }),

  toggleAutoRotate: () => set((s) => ({ isAutoRotate: !s.isAutoRotate })),
  toggleLabels: () => set((s) => ({
    labelsVisible: !s.labelsVisible,
    selectedHotspot: s.labelsVisible ? null : s.selectedHotspot,
  })),
  toggleTip: () => set((s) => ({ tipVisible: !s.tipVisible })),
  toggleStand: () => set((s) => ({ standVisible: !s.standVisible })),

  setLoading: (loading) => set((s) => ({ loading: { ...s.loading, ...loading } })),

  toggleFavourite: (id) => set((s) => ({
    favourites: s.favourites.includes(id)
      ? s.favourites.filter((f) => f !== id)
      : [...s.favourites, id],
  })),

  startPractice: (hotspotIds) => set({
    practice: { ...IDLE_PRACTICE, active: true, order: shuffle(hotspotIds) },
    selectedHotspot: null,
    hoveredHotspot: null,
    // Markers are the answer sheet; practice is impossible without them.
    labelsVisible: true,
  }),

  answerPractice: (hotspotId) => set((s) => {
    const { practice } = s;
    if (!practice.active || practice.phase !== 'asking') return {};
    const target = practice.order[practice.index];
    const right = hotspotId === target;
    return {
      practice: {
        ...practice,
        phase: 'feedback',
        picked: hotspotId,
        correct: practice.correct + (right ? 1 : 0),
      },
      // Reveal the right answer either way — that is the teaching moment.
      selectedHotspot: target,
    };
  }),

  advancePractice: () => set((s) => {
    const { practice } = s;
    if (!practice.active) return {};
    const next = practice.index + 1;
    if (next >= practice.order.length) {
      return { practice: { ...practice, phase: 'done' }, selectedHotspot: null };
    }
    return {
      practice: { ...practice, index: next, phase: 'asking', picked: null },
      selectedHotspot: null,
      hoveredHotspot: null,
    };
  }),

  endPractice: () => set({ practice: IDLE_PRACTICE, selectedHotspot: null, hoveredHotspot: null }),
}));

/** Convenience selectors — keep components subscribed to the narrowest slice. */
export const useSeed = () => useAtlas((s) => getSeed(s.seedId));
export const useViewId = () => useAtlas((s) => s.viewId);
