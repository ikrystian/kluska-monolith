import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeArticleHtml as clean } from '../src/lib/sanitize-article';

test('removes everything that can run code', () => {
  const result = clean(`<p onclick="x()">Hej</p><script>alert(1)</script><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">a</a>
    <iframe src="https://evil.example/x"></iframe><iframe srcdoc="<script>1</script>"></iframe><svg onload="x()"></svg><form action="/x"><input></form>`);
  assert.doesNotMatch(result, /script|onclick|onerror|onload|evil|srcdoc|<svg|<form|<input/i);
  assert.match(result, /<p>Hej<\/p>/);
});

test('keeps what the editor and the recipe scripts produce', () => {
  for (const html of [
    '<h3>🍲 Karta: Zupa</h3><table><tr><th>Makro</th><td>12 g</td></tr></table><blockquote>Rada</blockquote>',
    '<p style="text-align:center"><strong>a</strong> <em>b</em> <u>c</u></p>',
    '<ul><li>a</li></ul><ol><li>b</li></ol>',
  ]) assert.equal(clean(html), html);
  assert.match(clean('<img src="/upload-data/a.jpg" alt="x">'), /src="\/upload-data\/a\.jpg"/);
  assert.match(clean('<iframe src="https://www.youtube.com/embed/abc"></iframe>'), /youtube\.com\/embed\/abc/);
});

test('drops styles that could cover the page', () => {
  assert.doesNotMatch(clean('<div style="position:fixed;top:0;background:url(https://x)">a</div>'), /position|url/);
});
