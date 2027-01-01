import { EMPTY_ARTICLE, type ArticleFormValues } from './article-form';

/**
 * Working copies of articles being written, kept on this phone. Nothing the
 * author types is lost when the app is closed half way, and readers of a
 * published article see the changes only once they are saved.
 */

export interface ArticleDraft {
  values: ArticleFormValues;
  savedAt: string;
  /** `updatedAt` of the article the changes were started from. */
  basedOn?: string;
}

/** Id under which the copy of an article that does not exist yet is kept. */
export const NEW_ARTICLE = 'new';

const PREFIX = 'athlete-spa:article-draft:';
const keyOf = (userId: string, articleId: string) => `${PREFIX}${userId}:${articleId}`;

export function readDraft(userId: string, articleId: string): ArticleDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(keyOf(userId, articleId)) ?? 'null') as ArticleDraft | null;
    if (!draft?.values) return null;
    // A copy left by an older version of the app may lack newer fields.
    return { ...draft, values: { ...EMPTY_ARTICLE, ...draft.values } };
  } catch {
    return null;
  }
}

/** `false` when the phone's storage is full or blocked. */
export function writeDraft(userId: string, articleId: string, draft: ArticleDraft): boolean {
  try {
    localStorage.setItem(keyOf(userId, articleId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function removeDraft(userId: string, articleId: string): void {
  try {
    localStorage.removeItem(keyOf(userId, articleId));
  } catch {
    // Storage blocked: there was nothing to remove either.
  }
}

/** Ids of the author's articles with unsaved changes on this phone. */
export function draftIds(userId: string): Set<string> {
  const prefix = keyOf(userId, '');
  try {
    return new Set(Object.keys(localStorage).filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length)));
  } catch {
    return new Set();
  }
}
