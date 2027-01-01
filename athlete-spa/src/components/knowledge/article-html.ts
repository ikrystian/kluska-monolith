/**
 * The HTML of an article body on its way between the server, the reader and
 * the editor. The server has the last word on what is allowed
 * (src/lib/sanitize-article.ts in the backend); this keeps the app itself from
 * running anything that has not been through it yet.
 */

/** `src="/upload-data/…"`: media is stored relative to the backend, and this app runs on another origin. */
const ROOT_RELATIVE_MEDIA = /(<[^>]*?\s(?:src|poster)=)(["'])\/(?!\/)/gi;

export function withAbsoluteMedia(html: string, baseUrl: string): string {
  return html.replace(ROOT_RELATIVE_MEDIA, (_, before: string, quote: string) => `${before}${quote}${baseUrl}/`);
}

/** The reverse of `withAbsoluteMedia`, so the backend's address never ends up in the stored text. */
export function withRelativeMedia(html: string, baseUrl: string): string {
  if (!baseUrl) return html;
  return html.replaceAll(`="${baseUrl}/`, '="/').replaceAll(`='${baseUrl}/`, "='/");
}

/** Whether there is anything to read: an editor emptied by hand still holds `<p><br></p>`. */
export function hasContent(html: string): boolean {
  if (/<(img|video|audio|iframe)\b/i.test(html)) return true;
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, '') !== '';
}

/** What people type as an address → a link that works, or `null` for one that must not be used. */
export function normalizeLink(input: string): string | null {
  const value = input.trim();
  if (!value || /\s/.test(value)) return null;
  if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(value)) return `mailto:${value}`;
  const address = /^[a-z][a-z\d+.-]*:/i.test(value) && !/^[^/:]+\.[^/:]+:\d/.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(address);
    if (url.protocol === 'mailto:' || url.protocol === 'tel:') return address;
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? address : null;
  } catch {
    return null;
  }
}

const UNSAFE_TAGS = 'script, style, link, meta, base, object, embed, form, input, button, textarea, select, svg, math, template, noscript';
const URL_ATTRIBUTES = ['href', 'src', 'srcset', 'poster', 'action', 'formaction', 'xlink:href'];

function parse(html: string): HTMLElement {
  // A document made this way runs no scripts and loads no images.
  return new DOMParser().parseFromString(html, 'text/html').body;
}

/** The article's HTML without anything that can run code; layout and styles stay as they are. */
export function safeHtml(html: string): string {
  const body = parse(html);
  body.querySelectorAll(UNSAFE_TAGS).forEach(element => element.remove());
  for (const element of body.querySelectorAll('*')) {
    for (const { name, value } of [...element.attributes]) {
      const scheme = value.replace(/[\s\u0000-\u001f]/g, '').toLowerCase();
      const runsCode = name.startsWith('on') || name === 'srcdoc' || (URL_ATTRIBUTES.includes(name) && /^(javascript|vbscript|data:text)/.test(scheme));
      if (runsCode) element.removeAttribute(name);
    }
  }
  return body.innerHTML;
}

const PASTE_TAGS = new Set([
  'P', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'A', 'IMG',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD',
]);
const PASTE_ATTRIBUTES: Record<string, string[]> = { A: ['href'], IMG: ['src', 'alt'], TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'] };

/** Text pasted from Word, Google Docs or a website: its structure without its fonts, colours and wrappers. */
export function cleanPastedHtml(html: string): string {
  const body = parse(safeHtml(html));
  // Google Docs wraps everything it copies in a <b> that is not bold.
  body.querySelectorAll('b[style*="font-weight:normal"], b[style*="font-weight: normal"]').forEach(element => element.replaceWith(...element.childNodes));
  for (const element of [...body.querySelectorAll('*')]) {
    // Pictures pasted from a document live on the author's computer or inside the text; they are added with the picture button.
    if (element.tagName === 'IMG' && !/^https?:/i.test(element.getAttribute('src') ?? '')) {
      element.remove();
      continue;
    }
    if (!PASTE_TAGS.has(element.tagName)) {
      element.replaceWith(...element.childNodes);
      continue;
    }
    const allowed = PASTE_ATTRIBUTES[element.tagName] ?? [];
    for (const { name } of [...element.attributes]) if (!allowed.includes(name)) element.removeAttribute(name);
  }
  const comments = document.createTreeWalker(body, NodeFilter.SHOW_COMMENT);
  const found: Node[] = [];
  while (comments.nextNode()) found.push(comments.currentNode);
  found.forEach(node => node.parentNode?.removeChild(node));
  return body.innerHTML.trim();
}

const BLOCK_TAGS = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'DL', 'BLOCKQUOTE', 'PRE', 'TABLE', 'FIGURE', 'HR', 'SECTION', 'ARTICLE', 'HEADER',
  'FOOTER', 'ASIDE', 'DETAILS', 'VIDEO', 'AUDIO', 'IFRAME',
]);

/**
 * Repairs what the browser's editing commands leave behind: text outside any
 * paragraph, and the empty paragraphs around a block that was nested in one.
 */
export function tidyHtml(html: string): string {
  const body = parse(html);
  let paragraph: HTMLElement | null = null;
  for (const node of [...body.childNodes]) {
    const isBlock = node instanceof Element && BLOCK_TAGS.has(node.tagName);
    const isBlank = node.nodeType === Node.TEXT_NODE && !node.textContent?.trim();
    if (isBlock || node.nodeType === Node.COMMENT_NODE || (isBlank && !paragraph)) {
      paragraph = null;
      continue;
    }
    if (!paragraph) {
      paragraph = body.ownerDocument.createElement('p');
      node.before(paragraph);
    }
    paragraph.append(node);
  }
  body.querySelectorAll('p').forEach(element => !element.hasChildNodes() && element.remove());
  return body.innerHTML.trim();
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Plain text as paragraphs: an empty line starts a new one, a single break stays a break. */
export function textToHtml(text: string): string {
  const blocks = text.replace(/\r\n?/g, '\n').trim().split(/\n{2,}/);
  if (blocks.length === 1 && !blocks[0].includes('\n')) return escapeHtml(blocks[0]);
  return blocks.map(block => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`).join('');
}

/** One link as HTML, for when nothing is selected to turn into it. */
export function linkHtml(href: string, text: string): string {
  return `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
}

export function imageHtml(src: string, alt = ''): string {
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}">`;
}
