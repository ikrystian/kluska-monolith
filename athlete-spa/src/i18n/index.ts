import { createElement, Fragment, type ReactNode } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { format as formatWithDateFns } from 'date-fns';
import { de as deLocale, enGB as enLocale, pl as plLocale, type Locale } from 'date-fns/locale';

/**
 * App language: Polish (source), English, German.
 *
 * Polish is written straight in the code and doubles as the lookup key, so a
 * screen reads the same as before and a missing translation falls back to
 * Polish instead of showing a key:
 *
 *   t('Zapisz')                                      → 'Save' / 'Speichern'
 *   t('Dodano {name} do ulubionych', { name })       → placeholders in braces
 *   plural(count, 'trening', 'treningi', 'treningów') → '5 workouts'
 *   tx('Masz <b>{count}</b> nowych', { count, b: (c) => <b>{c}</b> }) → React nodes
 *   tc('zakres dat', 'Od')                           → same Polish word, different meaning
 *   tv(exercise.muscleGroup)                         → a Polish value stored in the database
 *
 * The translations live in `locales/en.json` and `locales/de.json`
 * (`"polski tekst": "translation"`; plurals as `"one|few|many": "one|other"`).
 * `node scripts/i18n-check.mjs` fails when a text used in the code has no
 * translation, and `--unwrapped` lists texts that still bypass `t()`.
 *
 * The dictionary is loaded before the app's modules are evaluated (main.tsx)
 * and a language change reloads the app, so `t()` is safe anywhere — module
 * constants, hooks, helpers outside React — and never needs re-rendering.
 */

export type Language = 'pl' | 'en' | 'de';

interface LanguageDef {
  id: Language;
  /** The language's own name — shown as is, never translated. */
  label: string;
  short: string;
  /** BCP 47 tag for `Intl` and `toLocale*String`. */
  locale: string;
}

export const LANGUAGES: readonly LanguageDef[] = [
  { id: 'pl', label: 'Polski', short: 'PL', locale: 'pl-PL' },
  { id: 'en', label: 'English', short: 'EN', locale: 'en-GB' },
  { id: 'de', label: 'Deutsch', short: 'DE', locale: 'de-DE' },
];

const STORAGE_KEY = 'athlete-spa:language';

const DATE_LOCALES: Record<Language, Locale> = { pl: plLocale, en: enLocale, de: deLocale };

type Dictionary = Record<string, string>;

// Each language is its own chunk; Polish needs none.
const DICTIONARIES = import.meta.glob<{ default: Dictionary }>('./locales/*.json');

function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language.id === value);
}

/** First of the device's preferred languages the app speaks; English for everyone else. */
function detectLanguage(): Language {
  const preferred = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);
  for (const tag of preferred) {
    const base = tag?.toLowerCase().split('-')[0];
    if (isLanguage(base)) return base;
  }
  return 'en';
}

function readStored(): Language | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isLanguage(stored) ? stored : null;
  } catch {
    return null;
  }
}

let language: Language = readStored() ?? detectLanguage();
let dictionary: Dictionary | null = null;
let pluralRules = new Intl.PluralRules(localeTag());

interface AppLocalePlugin {
  setLanguage(options: { language: Language }): Promise<void>;
}

const AppLocale = registerPlugin<AppLocalePlugin>('AppLocale');

/**
 * Home-screen widgets and system notifications are drawn by native code,
 * outside the WebView — it needs to be told which language the app is in.
 */
function syncNativeLanguage(): void {
  if (Capacitor.getPlatform() !== 'android') return;
  void AppLocale.setLanguage({ language }).catch(() => undefined);
}

/** Loads the active language's dictionary. Must settle before any app module calls `t()`. */
export async function initI18n(): Promise<void> {
  if (language !== 'pl') {
    try {
      const load = DICTIONARIES[`./locales/${language}.json`];
      dictionary = (await load()).default;
    } catch {
      // A missing or broken dictionary must not block the app — fall back to the source language.
      language = 'pl';
      dictionary = null;
    }
  }
  pluralRules = new Intl.PluralRules(localeTag());
  document.documentElement.lang = language;
  syncNativeLanguage();
}

export function getLanguage(): Language {
  return language;
}

/** Remembers the choice on this device and restarts the app in that language. */
export function setLanguage(next: Language): void {
  if (next === language) return;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Without storage the choice can't survive the reload, so there is nothing to switch to.
    return;
  }
  window.location.reload();
}

/** `pl-PL` / `en-GB` / `de-DE` — for `Intl.*` and `toLocale*String`. */
export function localeTag(): string {
  return LANGUAGES.find((def) => def.id === language)?.locale ?? 'pl-PL';
}

/** date-fns locale of the active language. */
export function dateLocale(): Locale {
  return DATE_LOCALES[language];
}

export type TParams = Record<string, string | number>;

const warned = new Set<string>();

function lookup(key: string, fallback: string, silent = false): string {
  if (!dictionary) return fallback;
  const translated = dictionary[key];
  if (translated !== undefined) return translated;
  if (import.meta.env.DEV && !silent && !warned.has(key)) {
    warned.add(key);
    console.warn(`[i18n] no ${language} translation for ${JSON.stringify(key)}`);
  }
  return fallback;
}

function interpolate(text: string, params?: TParams): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Translates a Polish text; `{name}` placeholders are filled from `params`. */
export function t(text: string, params?: TParams): string {
  return interpolate(lookup(text, text), params);
}

/**
 * Like `t()`, for a Polish text that needs a different translation depending
 * on where it is used. The dictionary key is `text##context`.
 */
export function tc(context: string, text: string, params?: TParams): string {
  return interpolate(lookup(`${text}##${context}`, text), params);
}

/**
 * Translates a Polish value that comes from data (a muscle group stored in the
 * database, a category from the API). Unknown values are shown unchanged.
 */
export function tv(value: string): string;
export function tv(value: string | null | undefined): string | null | undefined;
export function tv(value: string | null | undefined): string | null | undefined {
  return value ? lookup(value, value, true) : value;
}

/**
 * Marks a Polish text as translatable without translating it — for values
 * that must stay Polish in data and are shown later through `tv()`.
 */
export function msg<T extends string>(text: T): T {
  return text;
}

/** A label used in the middle of a sentence: lower-cased, except in German, where nouns keep their capital. */
export function inSentence(label: string): string {
  return language === 'de' ? label : label.toLowerCase();
}

function polishForm(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one;
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  return lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

/**
 * The noun form for a count, without the number. Polish needs three forms
 * (1 seria, 2 serie, 5 serii); the dictionary maps the triple
 * `"seria|serie|serii"` to the two forms of the target language (`"set|sets"`).
 */
export function pluralForm(count: number, one: string, few: string, many: string): string {
  const source = polishForm(Math.abs(count), one, few, many);
  if (!dictionary) return source;
  const forms = lookup(`${one}|${few}|${many}`, '').split('|');
  if (!forms[0]) return source;
  return pluralRules.select(count) === 'one' ? forms[0] : (forms[1] ?? forms[0]);
}

/** `5 ćwiczeń`, `2 ćwiczenia`, `1 ćwiczenie` → `5 exercises`, `1 exercise`. */
export function plural(count: number, one: string, few: string, many: string): string {
  return `${count} ${pluralForm(count, one, few, many)}`;
}

type RichValue = ReactNode | ((children: ReactNode) => ReactNode);

const RICH_TOKEN = /\{(\w+)\}|<(\w+)>([\s\S]*?)<\/\2>/g;

function renderRich(text: string, params: Record<string, RichValue>): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let index = 0;
  for (const match of text.matchAll(RICH_TOKEN)) {
    const start = match.index ?? 0;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    const [whole, placeholder, tag, inner] = match;
    const name = placeholder ?? tag;
    const value = params[name];
    let node: ReactNode;
    if (tag !== undefined && typeof value === 'function') node = value(renderRich(inner, params));
    else if (placeholder !== undefined && name in params && typeof value !== 'function') node = value;
    else node = whole;
    nodes.push(createElement(Fragment, { key: index++ }, node));
    cursor = start + whole.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

/**
 * `t()` for a sentence with markup inside: `{name}` takes any React node and
 * `<tag>…</tag>` is rendered by the function passed under `tag`, so the whole
 * sentence stays one translatable text.
 *
 *   tx('Masz <b>{count}</b> nowych wiadomości', { count, b: (c) => <strong>{c}</strong> })
 */
export function tx(text: string, params: Record<string, RichValue>): ReactNode {
  return renderRich(lookup(text, text), params);
}

/**
 * Patterns are written the Polish way (`d MMMM`, `dd.MM.yyyy`); German puts a
 * dot after the day and English separates numeric dates with slashes.
 */
function localizePattern(pattern: string): string {
  if (language === 'de') return pattern.replace(/\b(do|d)(?= MMM)/g, 'd.');
  if (language === 'en') return pattern.replace(/(?<=[dM])\.(?=[My])/g, '/');
  return pattern;
}

/** date-fns `format` in the active language: `formatDate(date, 'EEEE, d MMMM')`. */
export function formatDate(date: Date | number | string, pattern: string): string {
  return formatWithDateFns(date, localizePattern(pattern), { locale: dateLocale() });
}

/** A number in the active language's notation (decimal comma for pl/de, point for en). */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return value.toLocaleString(localeTag(), options);
}

/** A number with a fixed count of decimals: `formatDecimal(72.5, 1)` → `72,5` / `72.5`. */
export function formatDecimal(value: number, digits = 1): string {
  return formatNumber(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
