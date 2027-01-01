import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY_ARTICLE, buildArticleSchema, parseIngredients, toArticleFields, toFormValues, toRecipe } from '../src/components/knowledge/article-form';
import { hasContent, normalizeLink, textToHtml, withAbsoluteMedia, withRelativeMedia } from '../src/components/knowledge/article-html';
import { filterArticles, type ArticleSummary } from '../src/components/knowledge/article-list';
import type { Article } from '../src/lib/types';

const articleSchema = buildArticleSchema(text => text);
const API = 'https://api.example';
const recipe = { ...EMPTY_ARTICLE, title: 'Zupa', category: 'Przepisy', content: '<p>Gotuj.</p>' };
const problems = (values: typeof EMPTY_ARTICLE) => {
  const result = articleSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map(issue => issue.path[0]);
};

test('media addresses survive the way to the editor and back', () => {
  const stored = '<p><img alt="a" src="/upload-data/a.jpg"><img src="https://x.pl/b.jpg"><img src="//cdn.pl/c.jpg"></p><a href="/blog">/upload-data/a.jpg</a>';
  const shown = withAbsoluteMedia(stored, API);
  assert.match(shown, /src="https:\/\/api\.example\/upload-data\/a\.jpg"/);
  assert.match(shown, /src="https:\/\/x\.pl\/b\.jpg"/);
  assert.match(shown, /src="\/\/cdn\.pl\/c\.jpg"/);
  assert.equal(withRelativeMedia(shown, API), stored);
});

test('an emptied editor has no content, a lone picture does', () => {
  assert.equal(hasContent('<p><br></p>&nbsp; '), false);
  assert.equal(hasContent('<p>a</p>'), true);
  assert.equal(hasContent('<img src="/a.jpg">'), true);
});

test('links get a protocol and cannot run code', () => {
  assert.equal(normalizeLink(' example.pl/a '), 'https://example.pl/a');
  assert.equal(normalizeLink('http://example.pl'), 'http://example.pl');
  assert.equal(normalizeLink('example.pl:8080/a'), 'https://example.pl:8080/a');
  assert.equal(normalizeLink('jan@example.pl'), 'mailto:jan@example.pl');
  for (const bad of ['', 'abc', 'javascript:alert(1)', 'data:text/html,x', 'dwa słowa.pl']) assert.equal(normalizeLink(bad), null, bad);
});

test('pasted plain text becomes escaped paragraphs', () => {
  assert.equal(textToHtml('a < b'), 'a &lt; b');
  assert.equal(textToHtml('a\r\nb\n\n\nc'), '<p>a<br>b</p><p>c</p>');
});

test('requires title, category and content, and calories next to macros', () => {
  assert.deepEqual(problems(EMPTY_ARTICLE).sort(), ['category', 'content', 'title']);
  assert.deepEqual(problems(recipe), []);
  assert.deepEqual(problems({ ...recipe, protein: '30' }), ['calories']);
  assert.deepEqual(problems({ ...recipe, calories: '12,5', servings: '0' }), ['servings']);
  assert.deepEqual(problems({ ...recipe, calories: 'dużo' }), ['calories']);
  assert.deepEqual(problems({ ...recipe, coverImageUrl: 'javascript:alert(1)' }), ['coverImageUrl']);
});

test('builds the recipe block only for recipes that say something', () => {
  assert.equal(toRecipe(recipe), null);
  assert.equal(toRecipe({ ...recipe, category: 'Trening', calories: '500' }), null);
  assert.deepEqual(toRecipe({ ...recipe, calories: '520,4', protein: '35,25', servings: '', mealType: 'Lunch' }), {
    calories: 520, protein: 35.3, carbs: 0, fat: 0, servings: 1, mealType: 'Lunch',
  });
  assert.deepEqual(toRecipe({ ...recipe, ingredients: '- 300 g kurczaka\n\nsól' })?.ingredients, [{ name: 'kurczaka', amount: 300, unit: 'g' }, { name: 'sól' }]);
  assert.deepEqual(parseIngredients('999999 g ryżu'), [{ name: '999999 g ryżu' }]);
});

test('saving an unchanged article changes nothing in it', () => {
  const article: Article = {
    id: '1', title: 'Zupa', category: 'Przepisy', content: '<p>x</p>', authorId: 'u', authorName: 'A', status: 'published', createdAt: '2026-01-01', coverImageUrl: '/upload-data/a.jpg',
    // "opak." is not a unit the parser knows, 1500 would be shown with a separator.
    recipe: { calories: 500, protein: 1.5, carbs: 2, fat: 3, servings: 2, prepMinutes: 20, mealType: 'Dinner', dishName: 'Zupka', ingredients: [{ name: 'makaronu', amount: 2, unit: 'opak.' }, { name: 'wody', amount: 1500, unit: 'ml' }] },
  };
  const { title, category, content, coverImageUrl } = article;
  assert.deepEqual(toArticleFields(toFormValues(article), article), { title, category, content, coverImageUrl, recipe: article.recipe });
});

test('filters by status, category and words without diacritics, and sorts', () => {
  const row = (id: string, rest: Partial<ArticleSummary>): ArticleSummary => ({ id, title: id, authorId: 'u', authorName: 'A', category: 'Trening', status: 'published', createdAt: '2026-01-01', ...rest });
  const rows = [
    row('a', { title: 'Żurek', category: 'Przepisy', createdAt: '2026-01-03' }),
    row('b', { title: 'Łydki', status: 'draft', updatedAt: '2026-02-01' }),
    row('c', { title: 'Barki', createdAt: '2026-01-02', status: undefined as never }),
  ];
  const ids = (filters: object) => filterArticles(rows, { status: 'all', category: null, query: '', sort: 'edited', ...filters }).map(a => a.id).join('');
  assert.equal(ids({}), 'bac');
  assert.equal(ids({ sort: 'created' }), 'acb');
  assert.equal(ids({ sort: 'title' }), 'cba');
  assert.equal(ids({ status: 'draft' }), 'b');
  assert.equal(ids({ status: 'published' }), 'ac');
  assert.equal(ids({ category: 'Przepisy' }), 'a');
  assert.equal(ids({ query: 'zurek przep' }), 'a');
  assert.equal(ids({ query: 'lydki' }), 'b');
});
