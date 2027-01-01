/** One look of every chart: horizontal grid lines only, no axis lines, the same gaps. Spread onto the recharts elements. */
export const GRID = { vertical: false, stroke: 'hsl(var(--border))' } as const;
export const X_AXIS = { tickLine: false, axisLine: false, tickMargin: 8, minTickGap: 24 } as const;
export const Y_AXIS = { tickLine: false, axisLine: false, tickMargin: 4, width: 40 } as const;
export const MARGIN = { top: 8, right: 8, left: 0, bottom: 0 };
/** Vertical marker of the touched point, and the tinted column of a touched bar. */
export const LINE_CURSOR = { stroke: 'hsl(var(--border))' };
export const BAR_CURSOR = { fill: 'hsl(var(--secondary))' };
