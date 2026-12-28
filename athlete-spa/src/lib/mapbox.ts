/** Public Mapbox token (pk.…); maps render a placeholder when it is missing. */
export const MAPBOX_TOKEN: string | undefined = import.meta.env.VITE_MAPBOX_TOKEN;

export const MAP_STYLE = {
  dark: 'mapbox://styles/mapbox/dark-v11',
  light: 'mapbox://styles/mapbox/light-v11',
};

/** Mapbox Standard: one style for both themes, told apart by its light preset. */
export const MAP_STYLE_STANDARD = 'mapbox://styles/mapbox/standard';

export const LIGHT_PRESET = { dark: 'night', light: 'day' } as const;

/**
 * Mapbox Standard with 3D Lanes: carriageways, lane markings and crossings.
 * They appear from about zoom 16, and only in cities Mapbox has mapped (in
 * Poland that is Warsaw so far); elsewhere the ordinary roads show instead.
 */
export const lanes3dConfig = (theme: 'dark' | 'light') => ({
  basemap: {
    lightPreset: LIGHT_PRESET[theme],
    showHdRoads: true,
    showPointOfInterestLabels: false,
  },
});

/** Whether the OS asks for less motion; map animations then jump instead of play. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
