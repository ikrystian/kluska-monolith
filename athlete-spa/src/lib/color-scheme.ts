import { useSyncExternalStore } from 'react';
import { t } from '@/i18n';

/**
 * Colour scheme: the athlete's choice of the app's two accents — the action
 * colour (`--primary`) and the result colour (`--lime` / `--volt`). The values
 * themselves live in globals.css under `[data-accent='<id>']`; this module
 * only remembers which scheme is on and puts the attribute on `<html>`.
 *
 * Kept on the device (like the light/dark theme), so it applies before the
 * first paint and works for guests and offline.
 */

/** Hex mirrors of a scheme's tokens for places that can't read CSS variables (Mapbox paint). */
interface AccentHex {
  /** `--primary` */
  primary: string;
  /** `--volt`: the result colour as it reads on that theme's background. */
  result: string;
}

interface ColorSchemeDef {
  id: string;
  label: string;
  /** The two accents in words: action colour first, result colour second. */
  hint: string;
  hex: { dark: AccentHex; light: AccentHex };
}

export const COLOR_SCHEMES = [
  {
    id: 'zar',
    label: t('Żar'),
    hint: t('Pomarańcz i limonka'),
    hex: { dark: { primary: '#ff6929', result: '#c5f23a' }, light: { primary: '#e64c0a', result: '#65a30d' } },
  },
  {
    id: 'zmierzch',
    label: t('Zmierzch'),
    hint: t('Kobalt i morela'),
    hex: { dark: { primary: '#5c9aff', result: '#ffa66b' }, light: { primary: '#1659e9', result: '#a63c07' } },
  },
  {
    id: 'zorza',
    label: t('Zorza'),
    hint: t('Fiolet i turkus'),
    hex: { dark: { primary: '#b780ff', result: '#28e2c9' }, light: { primary: '#7c31dd', result: '#00756d' } },
  },
  {
    id: 'malina',
    label: t('Malina'),
    hint: t('Malina i mięta'),
    hex: { dark: { primary: '#ff57a0', result: '#3ce294' }, light: { primary: '#ca1664', result: '#007546' } },
  },
  {
    id: 'cytrus',
    label: t('Cytrus'),
    hint: t('Szmaragd i cytryna'),
    hex: { dark: { primary: '#21ca86', result: '#ffee2e' }, light: { primary: '#097b55', result: '#856a00' } },
  },
  {
    id: 'kreda',
    label: t('Kreda'),
    hint: t('Kreda i limonka'),
    hex: { dark: { primary: '#f5f2eb', result: '#c5f23a' }, light: { primary: '#1f2228', result: '#65a30d' } },
  },
] as const satisfies readonly ColorSchemeDef[];

export type ColorSchemeId = (typeof COLOR_SCHEMES)[number]['id'];

export const DEFAULT_COLOR_SCHEME: ColorSchemeId = 'zar';

const STORAGE_KEY = 'athlete-spa:color-scheme';

function isColorSchemeId(value: unknown): value is ColorSchemeId {
  return COLOR_SCHEMES.some((scheme) => scheme.id === value);
}

function readStored(): ColorSchemeId {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isColorSchemeId(stored) ? stored : DEFAULT_COLOR_SCHEME;
  } catch {
    return DEFAULT_COLOR_SCHEME;
  }
}

let current: ColorSchemeId = readStored();
const listeners = new Set<() => void>();

function apply(id: ColorSchemeId): void {
  document.documentElement.dataset.accent = id;
}

// Runs on import (main.tsx pulls this in before the first render), so the
// stored scheme is already on <html> when React paints anything.
apply(current);

export function getColorScheme(): ColorSchemeId {
  return current;
}

export function setColorScheme(id: ColorSchemeId): void {
  if (id === current) return;
  current = id;
  apply(id);
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Private mode / storage full — the choice still holds for this session.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function colorSchemeDef(id: ColorSchemeId) {
  return COLOR_SCHEMES.find((scheme) => scheme.id === id) ?? COLOR_SCHEMES[0];
}

/** The active scheme and its setter; every component using it follows a change at once. */
export function useColorScheme(): [ColorSchemeId, (id: ColorSchemeId) => void] {
  const scheme = useSyncExternalStore(subscribe, getColorScheme, getColorScheme);
  return [scheme, setColorScheme];
}

/** Hex accents of the active scheme for the given theme — for Mapbox layers. */
export function useAccentHex(theme: 'light' | 'dark'): AccentHex {
  const [scheme] = useColorScheme();
  return colorSchemeDef(scheme).hex[theme];
}
