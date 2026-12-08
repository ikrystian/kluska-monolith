import { z } from 'zod';

/**
 * „Nowości”: announcements of new app features, written by the admin and shown
 * to users as a „Co nowego” sheet and a list in the athlete app, optionally
 * mirrored as an in-app notification and an e-mail.
 *
 * This file is safe to import from client components (no database access).
 */

export const UPDATE_LANGUAGES = ['pl', 'en', 'de'] as const;
export type UpdateLanguage = (typeof UPDATE_LANGUAGES)[number];

export const UPDATE_AUDIENCES = ['all', 'athletes', 'trainers'] as const;
export type UpdateAudience = (typeof UPDATE_AUDIENCES)[number];

export const UPDATE_STATUSES = ['draft', 'scheduled', 'published'] as const;
export type UpdateStatus = (typeof UPDATE_STATUSES)[number];

export const UPDATE_AUDIENCE_LABEL: Record<UpdateAudience, string> = {
  all: 'Wszyscy',
  athletes: 'Sportowcy',
  trainers: 'Trenerzy',
};

export const UPDATE_STATUS_LABEL: Record<UpdateStatus, string> = {
  draft: 'Szkic',
  scheduled: 'Zaplanowana',
  published: 'Opublikowana',
};

export const UPDATE_LIMITS = { title: 70, summary: 160, body: 2000, ctaLabel: 24, link: 500 } as const;

const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

/** Screens of the athlete app an update can open. */
export const UPDATE_LINK_PRESETS = [
  { href: '/athlete/dashboard', label: 'Ekran główny' },
  { href: '/athlete/log', label: 'Nowy trening' },
  { href: '/athlete/calendar', label: 'Kalendarz' },
  { href: '/athlete/running', label: 'Bieganie' },
  { href: '/athlete/nutrition', label: 'Kalorie' },
  { href: '/athlete/habits', label: 'Nawyki' },
  { href: '/athlete/goals', label: 'Cele' },
  { href: '/athlete/progress', label: 'Postępy' },
  { href: '/athlete/social', label: 'Ekipa' },
  { href: '/athlete/knowledge-zone', label: 'Strefa wiedzy' },
  { href: '/athlete/shop', label: 'Sklep' },
  { href: '/athlete/settings', label: 'Ustawienia' },
] as const;

/** What one language of an update says; a blank field falls back to Polish. */
export interface UpdateTexts {
  title?: string;
  summary?: string;
  body?: string;
  ctaLabel?: string;
}

export type UpdateTranslations = Partial<Record<Exclude<UpdateLanguage, 'pl'>, UpdateTexts>>;

export interface UpdateDelivery {
  state: 'none' | 'pending' | 'running' | 'done';
  /** People the update was addressed to when delivery started. */
  recipients: number;
  notifications: number;
  emails: number;
  emailsFailed: number;
  startedAt?: string | null;
  finishedAt?: string | null;
}

/** An update as the admin panel reads it. */
export interface ProductUpdateData {
  id: string;
  title: string;
  summary?: string;
  body?: string;
  imageUrl?: string;
  ctaLabel?: string;
  link?: string;
  requiresAppVersion?: string;
  translations?: UpdateTranslations;
  audience: UpdateAudience;
  status: UpdateStatus;
  publishAt?: string | null;
  publishedAt?: string | null;
  channels: { notification: boolean; email: boolean };
  delivery: UpdateDelivery;
  /** Filled by the list endpoint for published updates: how many recipients opened „Co nowego”. */
  seenCount?: number;
  /** Filled by the list endpoint for published updates: the people it was addressed to. */
  audienceSize?: number;
  createdAt: string;
  updatedAt: string;
}

/** An update as the athlete app receives it. */
export interface LiveProductUpdate {
  id: string;
  title: string;
  summary?: string;
  body?: string;
  imageUrl?: string;
  ctaLabel?: string;
  link?: string;
  requiresAppVersion?: string;
  translations?: UpdateTranslations;
  publishedAt: string;
  /** Published after the user last looked and after the account was made. */
  isNew: boolean;
}

export interface LocalizedUpdateTexts {
  title: string;
  summary: string;
  body: string;
  ctaLabel: string;
}

/** The update's words in `language`, field by field falling back to Polish. */
export function localizeUpdate(
  update: { title: string; summary?: string; body?: string; ctaLabel?: string; translations?: UpdateTranslations },
  language: string | null | undefined
): LocalizedUpdateTexts {
  const translated: UpdateTexts = language === 'en' || language === 'de' ? (update.translations?.[language] ?? {}) : {};
  const pick = (field: keyof UpdateTexts) => translated[field]?.trim() || update[field]?.trim() || '';
  return { title: pick('title'), summary: pick('summary'), body: pick('body'), ctaLabel: pick('ctaLabel') };
}

/** `1.2.10` vs `1.2.9`: negative when `a` is the older version. */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Roles an audience is addressed to. Admins are never recipients. */
export function audienceRoles(audience: UpdateAudience): ('athlete' | 'trainer')[] {
  if (audience === 'athletes') return ['athlete'];
  if (audience === 'trainers') return ['trainer'];
  return ['athlete', 'trainer'];
}

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label}: maksymalnie ${max} znaków.`)
    .nullish()
    .transform((value) => value || undefined);

const textsSchema = z
  .object({
    title: optionalText(UPDATE_LIMITS.title, 'Tytuł'),
    summary: optionalText(UPDATE_LIMITS.summary, 'Opis'),
    body: optionalText(UPDATE_LIMITS.body, 'Treść'),
    ctaLabel: optionalText(UPDATE_LIMITS.ctaLabel, 'Tekst przycisku'),
  })
  .nullish()
  .transform((texts) => {
    const clean = Object.fromEntries(Object.entries(texts ?? {}).filter(([, value]) => value !== undefined));
    return Object.keys(clean).length > 0 ? (clean as UpdateTexts) : undefined;
  });

/** Validates the editable part of an update, as sent by the admin form. */
export const productUpdateInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Tytuł jest wymagany.')
      .max(UPDATE_LIMITS.title, `Tytuł: maksymalnie ${UPDATE_LIMITS.title} znaków.`),
    summary: optionalText(UPDATE_LIMITS.summary, 'Opis'),
    body: optionalText(UPDATE_LIMITS.body, 'Treść'),
    imageUrl: optionalText(UPDATE_LIMITS.link, 'Obraz'),
    ctaLabel: optionalText(UPDATE_LIMITS.ctaLabel, 'Tekst przycisku'),
    link: optionalText(UPDATE_LIMITS.link, 'Link'),
    requiresAppVersion: optionalText(20, 'Wersja aplikacji'),
    translations: z
      .object({ en: textsSchema, de: textsSchema })
      .nullish()
      .transform((translations) => {
        const clean: UpdateTranslations = {};
        if (translations?.en) clean.en = translations.en;
        if (translations?.de) clean.de = translations.de;
        return clean;
      }),
    audience: z.enum(UPDATE_AUDIENCES, { message: 'Wybierz odbiorców.' }).default('all'),
  })
  .superRefine((update, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });

    if (!update.summary && !update.body) fail('summary', 'Dodaj krótki opis albo treść.');
    if (update.link && !/^(\/athlete\/|https:\/\/)/.test(update.link)) {
      fail('link', 'Link musi zaczynać się od /athlete/ albo https://.');
    }
    if (update.imageUrl && !/^(\/upload-data\/|\/api\/images\/|https:\/\/)/.test(update.imageUrl)) {
      fail('imageUrl', 'Obraz musi być przesłanym plikiem albo adresem https://.');
    }
    if (update.requiresAppVersion && !VERSION_PATTERN.test(update.requiresAppVersion)) {
      fail('requiresAppVersion', 'Wersja musi mieć postać 1.2.3.');
    }
  });

export type ProductUpdateInput = z.infer<typeof productUpdateInputSchema>;

/** What the admin chooses when publishing. */
export const publishInputSchema = z.object({
  /** In the future: schedules. Missing or past: publishes now. */
  publishAt: z.string().nullish(),
  notification: z.boolean().default(false),
  email: z.boolean().default(false),
});
