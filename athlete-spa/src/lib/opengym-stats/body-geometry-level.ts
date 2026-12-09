export interface BodyView {
  vb: string;
  p: Record<string, string[]>;
  blend: Record<string, string[]>;
}

export interface BodyGeometry {
  male: { front: BodyView; back: BodyView };
  female: { front: BodyView; back: BodyView };
}

export const INERT_PARTS = ['head', 'hair', 'neck', 'hands', 'feet', 'knees', 'ankles'] as const;

export function regionLevel(levels: Record<string, number>, slug: string, view: BodyView): number {
  const own = levels?.[slug] || 0;
  const more = view?.blend?.[slug];
  return more ? Math.max(own, ...more.map((m) => levels?.[m] || 0)) : own;
}
