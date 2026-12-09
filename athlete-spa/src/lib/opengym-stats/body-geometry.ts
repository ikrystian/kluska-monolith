import PATHS, { type BodyPathsRaw } from './body-paths';
import type { BodyGeometry, BodyView } from './body-geometry-level';

export { INERT_PARTS, regionLevel, type BodyGeometry, type BodyView } from './body-geometry-level';

const SPLIT: Record<'male' | 'female', Record<'front' | 'back', Record<string, Record<string, number[]>>>> = {
  male: {
    front: {
      deltoids: { 'front-delts': [0, 1] },
      obliques: { obliques: [6, 7, 14, 15], serratus: [0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13] },
    },
    back: {
      deltoids: { 'rear-delts': [0, 1] },
      'upper-back': { lats: [1, 5], 'upper-back': [0, 2, 3, 4] },
    },
  },
  female: {
    front: {
      deltoids: { 'side-delts': [0, 2], 'front-delts': [1, 3] },
      obliques: { obliques: [4, 8], serratus: [0, 1, 2, 3, 5, 6, 7, 9, 10, 11] },
    },
    back: {
      deltoids: { 'rear-delts': [0, 1] },
      'upper-back': { lats: [1, 3], 'upper-back': [0, 2] },
    },
  },
};

function splitView(
  view: { vb: string; p: Record<string, string[]> },
  rules: Record<string, Record<string, number[]>> | undefined
): BodyView {
  const p: Record<string, string[]> = { ...view.p };
  for (const [from, to] of Object.entries(rules || {})) {
    const list = view.p[from] || [];
    delete p[from];
    for (const [slug, idx] of Object.entries(to)) {
      p[slug] = [...(p[slug] || []), ...idx.map((i) => list[i]).filter(Boolean)];
    }
  }
  const blend: Record<string, string[]> = {};
  if (!p['side-delts']) {
    for (const head of ['front-delts', 'rear-delts']) {
      if (p[head]) blend[head] = ['side-delts'];
    }
  }
  return { ...view, p, blend };
}

export function splitBody(paths: BodyPathsRaw = PATHS): BodyGeometry {
  return {
    male: {
      front: splitView(paths.male.front, SPLIT.male.front),
      back: splitView(paths.male.back, SPLIT.male.back),
    },
    female: {
      front: splitView(paths.female.front, SPLIT.female.front),
      back: splitView(paths.female.back, SPLIT.female.back),
    },
  };
}

export default splitBody();
