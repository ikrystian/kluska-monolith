#!/usr/bin/env node
/**
 * i18n audit for athlete-spa.
 *
 *   node scripts/i18n-check.mjs            coverage: every t()/tn() source text has an en + de translation
 *   node scripts/i18n-check.mjs --unwrapped [path…]   list texts that still look user-facing but are not wrapped
 *   node scripts/i18n-check.mjs --keys [path…]        dump the source texts used under the given paths (JSON)
 *
 * Polish is the source language: the Polish text itself is the lookup key
 * (see src/i18n/index.ts), so "coverage" means the en/de dictionaries hold an
 * entry for every Polish text the code passes to t()/tn()/tx().
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'rolldown/parseAst';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const LOCALES = join(SRC, 'i18n', 'locales');

const args = process.argv.slice(2);
const MODES = ['--unwrapped', '--summary', '--keys', '--coverage'];
const mode = args.find((a) => MODES.includes(a)) ?? '--coverage';
const partIndex = args.indexOf('--part');
const paths = args.filter((a, i) => !a.startsWith('--') && (partIndex === -1 || i !== partIndex + 1));

/** Functions whose first argument is a Polish source text. */
const T_FUNCS = new Set(['t', 'tx', 'msg']);
/** tc(context, text): the key is `text##context`. */
const TC_FUNCS = new Set(['tc']);
/** tv(value) translates data values; a literal argument still counts as a used text. */
const TV_FUNCS = new Set(['tv']);
/** plural(count, one, few, many) — arguments 1..3 form the key `one|few|many`. */
const TN_FUNCS = new Set(['plural', 'pluralForm']);
/** Enums whose Polish values are stored in the database and shown through tv(). */
const VALUE_ENUMS = new Set(['MuscleGroupName']);

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === 'node_modules' || full === join(SRC, 'i18n')) continue;
      out.push(...listFiles(full));
    } else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

function targetFiles() {
  if (paths.length === 0) return listFiles(SRC);
  const out = [];
  for (const p of paths) {
    const full = resolve(ROOT, p);
    if (!existsSync(full)) {
      console.error(`No such path: ${p}`);
      process.exit(2);
    }
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

const POLISH = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;

/** Units, abbreviations and brand names that read the same in every language. */
const INTERNATIONAL = new Set([
  'kg', 'km', 'kcal', 'cm', 'mm', 'min', 'g', 'mg', 'ml', 'l', 'm', 's', 'h', 'lbs', 'lb', 'bpm', 'km/h', 'min/km', '/km',
  'XP', 'RPE', 'RIR', '1RM', 'GPS', 'BMI', 'PR', 'PB', 'AI', 'OK', 'Strava', 'Instagram', 'Facebook', 'Spotify', 'TikTok',
  'YouTube', 'Google', 'Apple', 'Android', 'iOS', 'FitCoins', 'FitCoin', 'Leniwa Kluska', 'LeniwaKluska', '#leniwakluska',
  'Mapbox', 'OpenStreetMap', 'Email', 'E-mail', 'Lightweight, baby!', 'vs', 'max', 'avg', 'kJ', 'W', 'Hz', 'px',
  'KB', 'MB', 'GB', 'Twitter', 'X', 'ID', 'URL', 'GIF', 'VS', 'spm',
]);

/**
 * Values stored in the database or sent to the API as they are: an English
 * sentinel or a legacy default. Shown through a translated label elsewhere.
 */
const DATA_VALUES = new Set([
  'Rest Day', 'Breakfast', 'Lunch', 'Dinner', 'Snack', 'Anonymous', 'Unknown Exercise', 'Admin', 'Anonimowy autor',
]);


const LETTERS = /\p{L}{2,}/u;

/** JSX attributes that never hold user-facing text. */
const NON_TEXT_ATTRS = new Set([
  'className', 'class', 'id', 'key', 'type', 'name', 'href', 'to', 'src', 'srcSet', 'variant', 'size', 'side', 'align',
  'role', 'htmlFor', 'style', 'viewBox', 'd', 'fill', 'stroke', 'strokeLinecap', 'strokeLinejoin', 'strokeWidth',
  'xmlns', 'target', 'rel', 'method', 'autoComplete', 'inputMode', 'mode', 'dataKey', 'value', 'defaultValue', 'asChild',
  'orientation', 'dir', 'tabIndex', 'accept', 'pattern', 'preserveAspectRatio', 'transform', 'points', 'offset',
  'stopColor', 'gradientUnits', 'clipPath', 'mask', 'filter', 'enterKeyHint', 'autoCapitalize', 'loading', 'decoding',
  'crossOrigin', 'referrerPolicy', 'layout', 'layoutId', 'position', 'collisionPadding', 'sideOffset', 'scope',
  'colorScheme', 'stackId', 'yAxisId', 'xAxisId', 'textAnchor', 'dominantBaseline', 'fontFamily', 'fontWeight',
  'capture', 'sizes', 'media', 'as', 'form', 'step', 'min', 'max', 'in', 'result', 'values', 'attributeName', 'dur',
  'repeatCount', 'begin', 'calcMode', 'keyTimes', 'keySplines', 'fillRule', 'clipRule', 'strokeDasharray', 'x', 'y',
  'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'x2', 'y1', 'y2', 'width', 'height', 'opacity', 'color', 'icon', 'tone', 'accent',
  'iconClassName', 'containerClassName', 'contentClassName', 'triggerClassName', 'trigger', 'animation', 'easing',
  'initial', 'animate', 'exit', 'whileTap', 'whileHover', 'transition', 'data', 'path', 'element', 'event', 'locale',
  'mapStyle', 'projection', 'anchor', 'cursor', 'interactiveLayerIds', 'beforeId', 'tileLayer', 'attribution', 'url',
  'inputmode', 'spellCheck', 'autoCorrect', 'testId', 'slot', 'part', 'shape', 'weight', 'direction', 'gap', 'justify',
]);

/** Call expressions whose string arguments are never user-facing. */
const NON_TEXT_CALLS = new Set([
  'cn', 'clsx', 'cva', 'twMerge', 'require', 'import', 'lazy', 'navigate', 'useNavigate', 'haptic', 'getItem', 'setItem',
  'removeItem', 'addEventListener', 'removeEventListener', 'createElement', 'querySelector', 'querySelectorAll',
  'getElementById', 'matchMedia', 'getAttribute', 'setAttribute', 'removeAttribute', 'startsWith', 'endsWith',
  'includes', 'indexOf', 'split', 'join', 'replace', 'replaceAll', 'match', 'test', 'padStart', 'padEnd', 'localeCompare',
  'log', 'warn', 'error', 'info', 'debug', 'useDoc', 'useCollection', 'useSWR', 'mutate', 'fetch', 'apiFetch', 'get',
  'post', 'put', 'patch', 'delete', 'append', 'set', 'has', 'registerPlugin', 'getContext', 'toLocaleString',
  'toLocaleDateString', 'toLocaleTimeString', 'format', 'formatDate', 'parse', 'Error', 'TypeError', 'RangeError',
  'tint', 'hsl', 'rgba', 'rgb', 'closest', 'matches', 'classList', 'add', 'remove', 'toggle', 'contains', 'dispatchEvent',
  'CustomEvent', 'Event', 'URL', 'URLSearchParams', 'Blob', 'File', 'RegExp', 'Symbol', 'postMessage', 'emit', 'on',
  'off', 'once', 'invalidate', 'invalidateCache', 'isFeatureEnabled', 'literal', 'enum', 'toDataURL', 'toBlob',
  'setProperty', 'getPropertyValue', 'removeProperty', 'addColorStop', 'createLinearGradient', 'measureText',
  'isPluginAvailable', 'enqueue', 'animated', 'UnsupportedQuery',
]);

/** Object keys whose string values are styling/identity, not text. */
const NON_TEXT_KEYS = new Set([
  'id', 'key', 'className', 'class', 'href', 'to', 'path', 'route', 'url', 'src', 'icon', 'color', 'bg', 'fg', 'tone',
  'variant', 'type', 'kind', 'role', 'method', 'mode', 'status', 'field', 'accent', 'tint', 'gradient', 'ring', 'text',
  'border', 'fill', 'stroke', 'background', 'backgroundColor', 'image', 'cover', 'slug', 'value', 'event', 'category',
  'unitKey', 'dataKey', 'storageKey', 'endpoint', 'collection', 'font', 'fontFamily', 'easing', 'ease', 'position',
  'side', 'align', 'element', 'selector', 'target', 'iconClassName', 'cls', 'shadow', 'glow', 'hex', 'dark', 'light',
  'primary', 'result', 'stroke', 'surface', 'chip', 'badge', 'dot', 'bar', 'track', 'from', 'via', 'weekday', 'month',
  'day', 'year', 'hour', 'minute', 'second', 'timeZone', 'hourCycle', 'dateStyle', 'timeStyle', 'style', 'notation',
  'unit', 'unitDisplay', 'currency', 'display', 'behavior', 'block', 'inline', 'credentials', 'cache', 'sort', 'order',
  'orderBy', 'direction', 'layout', 'transform', 'transformOrigin', 'filter', 'opacity', 'pointerEvents', 'overflow',
  'touchAction', 'willChange', 'animation', 'transition', 'width', 'height', 'top', 'left', 'right', 'bottom', 'inset',
  'margin', 'padding', 'gridTemplateColumns', 'gridTemplateRows', 'borderRadius', 'boxShadow', 'fontSize', 'fontWeight',
  'lineHeight', 'letterSpacing', 'textAlign', 'textTransform', 'whiteSpace', 'zIndex', 'cursor', 'visibility', 'clipPath',
  'maskImage', 'WebkitMaskImage', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'objectFit', 'objectPosition',
  'strokeDasharray', 'strokeLinecap', 'mixBlendMode', 'backdropFilter', 'WebkitBackdropFilter', 'content', 'flex',
  'alignItems', 'justifyContent', 'flexDirection', 'aspectRatio', 'colorScheme', 'accentColor', 'borderColor', 'outline',
  'textShadow', 'fontVariantNumeric', 'userSelect', 'scrollSnapType', 'scrollSnapAlign', 'overscrollBehavior',
]);

/** Object keys that hold database values (compared, never rendered as they are). */
const DATA_KEYS = new Set(['muscles']);

function looksLikeText(value) {
  const s = value.trim();
  if (s.length < 2) return false;
  if (!LETTERS.test(s)) return false;
  // What is left once placeholders, digits and punctuation are gone: only a unit or a brand?
  const words = s.replaceAll('{…}', ' ').split(/[\s·•|,;:()+\-–—/\d.%×]+/).filter((word) => /\p{L}/u.test(word));
  if (words.length === 0 || words.every((word) => INTERNATIONAL.has(word))) return false;
  if (INTERNATIONAL.has(s) || DATA_VALUES.has(s)) return false;
  if (/^[A-Za-z0-9_]+(\.({…}|[A-Za-z0-9_]+))+$/.test(s)) return false; // form field paths: series.{…}.sets
  if (/^[A-Z][a-z0-9]+([A-Z][a-z0-9]*)+$/.test(s)) return false; // PascalCase identifiers: plugin and component names
  if (/[{};=]/.test(s.replaceAll('{…}', '')) && !POLISH.test(s)) return false; // css blocks, query strings
  if (/^[[.<#$]/.test(s) && !/\s\p{L}{3,}\s/u.test(s)) return false; // selectors, markup, operators
  if (/^(\d+ )?\d*(px)? ?"[^"]+"(, ?("[^"]+"|[a-z-]+))*$/.test(s)) return false; // font shorthands and stacks
  if (/^data(Min|Max)\b/.test(s)) return false; // recharts domain expressions
  if (s.includes('{…}') && /^[a-zA-Z0-9/_?&().:-]*$/.test(s.replaceAll('{…}', ''))) return false; // ids, paths, css values built from parts
  if (POLISH.test(s)) return true;
  // URLs, paths, routes, mime types, css, keys, ids.
  if (/^(https?:|\/|\.\/|\.\.\/|#|@|data:|blob:|mailto:|tel:)/.test(s)) return false;
  if (/^[a-z0-9_.:/-]+$/.test(s)) return false; // kebab/snake/dotted identifiers, lower-case words
  if (/^[A-Z0-9_]+$/.test(s)) return false; // CONSTANT_CASE
  if (/^[a-z]+[A-Z][A-Za-z0-9]*$/.test(s)) return false; // camelCase
  if (/^[A-Za-z]+\.[A-Za-z.]+$/.test(s)) return false; // Foo.bar
  if (/(^|\s)(-?[a-z]+:)?-?[a-z]+(-[a-z0-9./[\]%]+)+(\s|$)/.test(s) && !/[.!?…]$/.test(s) && !/\p{Lu}/u.test(s)) return false; // tailwind classes
  const tokens = s.replaceAll('{…}', '').split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  if (tokens.every((token) => /^[!a-z0-9_.:/\-[\]()%#,&>*='+@]+$/.test(token)) && tokens.some((token) => /[-:\d[]/.test(token))) return false; // class lists
  if (/^(hsl|rgb|rgba|var|calc|url|linear-gradient|radial-gradient|translate|scale|rotate|cubic-bezier)\(/.test(s)) return false;
  if (/^[\d\s.,%a-z()-]+$/.test(s) && /\d/.test(s)) return false; // "0 0 24 24", "1.5rem", "100%"
  if (/^[MmLlHhVvCcSsQqTtAaZz0-9\s.,-]+$/.test(s)) return false; // svg path data
  if (/^[yMdHhmsEaLQwxXzZOoPpBbGgKkSTtu\s.,:/'-]+$/.test(s) && /[yMdHhm]/.test(s) && s.length <= 24) return false; // date-fns patterns
  if (/^(application|image|text|audio|video|multipart)\//.test(s)) return false;
  return true;
}

/**
 * Inside a context that normally holds no text (a `text:`/`value:` key, a
 * `className`-like prop, an argument of a technical call) a string is still
 * reported when it is unmistakably Polish prose.
 */
function looksLikeProse(value) {
  const s = value.trim();
  if (s.length < 3 || !POLISH.test(s)) return false;
  return !/^[a-z0-9_.:/-]+$/.test(s);
}

/** JSX text is prose by default; only units and brand names are let through. */
function looksLikeJsxText(value) {
  const s = value.trim();
  if (INTERNATIONAL.has(s)) return false;
  const words = s.split(/[\s·•|,;:()+\-–—/\d.%×]+/).filter((word) => /\p{L}/u.test(word));
  return words.length > 0 && !words.every((word) => INTERNATIONAL.has(word));
}

const results = { keys: new Map(), plurals: new Map(), unwrapped: [] };

function lineOf(src, pos) {
  let line = 1;
  for (let i = 0; i < pos && i < src.length; i++) if (src.charCodeAt(i) === 10) line++;
  return line;
}

function calleeName(node) {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'MemberExpression' && node.property?.type === 'Identifier') return node.property.name;
  return null;
}

function staticString(node) {
  if (!node) return null;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked;
  return null;
}

function scanFile(file) {
  const src = readFileSync(file, 'utf8');
  const rel = relative(ROOT, file);
  let ast;
  try {
    ast = parseAst(src, { lang: file.endsWith('.tsx') ? 'tsx' : 'ts' });
  } catch (error) {
    console.error(`PARSE ERROR ${rel}: ${String(error.message).split('\n')[0]}`);
    process.exitCode = 1;
    return;
  }

  const addKey = (map, key, node) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(`${rel}:${lineOf(src, node.start)}`);
  };

  const lines = src.split('\n');
  const report = (node, text, kind) => {
    // `i18n-ignore` on the same or the previous line: deliberately not translated.
    const line = lineOf(src, node.start);
    if (/i18n-ignore/.test(lines[line - 1] ?? '') || /i18n-ignore/.test(lines[line - 2] ?? '')) return;
    results.unwrapped.push({ file: rel, line: lineOf(src, node.start), kind, text: text.replace(/\s+/g, ' ').trim() });
  };

  /** ctx: { skip: bool } — skip = inside a context whose strings are not user text. */
  function walk(node, ctx) {
    if (!node || typeof node.type !== 'string') return;
    const type = node.type;

    if (type === 'ImportDeclaration' || type === 'ExportAllDeclaration' || type === 'ImportExpression') return;
    if (type === 'ExportNamedDeclaration' && node.source) return;
    if (type.startsWith('TS')) {
      // Types hold no runtime text; only unwrap the expression-carrying wrappers.
      if (type === 'TSAsExpression' || type === 'TSNonNullExpression' || type === 'TSSatisfiesExpression') {
        walk(node.expression, ctx);
      } else if (type === 'TSEnumDeclaration') {
        const registered = VALUE_ENUMS.has(node.id?.name);
        for (const member of node.body?.members ?? node.members ?? []) {
          const value = staticString(member.initializer);
          if (registered && value !== null) addKey(results.keys, value, member);
        }
      }
      return;
    }

    // 'use client' and friends.
    if (type === 'ExpressionStatement' && node.directive) return;
    if (
      type === 'AssignmentExpression' &&
      node.left?.type === 'MemberExpression' &&
      node.left.property?.name === 'displayName'
    ) {
      return;
    }

    if (type === 'CallExpression' || type === 'NewExpression') {
      const name = calleeName(node.callee);
      const direct = name !== null && node.callee.type === 'Identifier';
      const dynamic = (kind) =>
        results.unwrapped.push({ file: rel, line: lineOf(src, node.start), kind, text: src.slice(node.start, Math.min(node.end, node.start + 80)) });
      if (direct && T_FUNCS.has(name)) {
        const text = staticString(node.arguments[0]);
        if (text === null) dynamic('dynamic-t');
        else addKey(results.keys, text, node);
        // Remaining arguments (params) may hold nested calls.
        for (const arg of node.arguments.slice(1)) walk(arg, ctx);
        return;
      }
      if (direct && TC_FUNCS.has(name)) {
        const context = staticString(node.arguments[0]);
        const text = staticString(node.arguments[1]);
        if (context === null || text === null) dynamic('dynamic-t');
        else addKey(results.keys, `${text}##${context}`, node);
        for (const arg of node.arguments.slice(2)) walk(arg, ctx);
        return;
      }
      if (direct && TV_FUNCS.has(name)) {
        const text = staticString(node.arguments[0]);
        if (text !== null) addKey(results.keys, text, node);
        else walk(node.arguments[0], { ...ctx, skip: true, identity: true });
        return;
      }
      if (direct && TN_FUNCS.has(name)) {
        const forms = node.arguments.slice(1, 4).map(staticString);
        if (forms.length < 3 || forms.some((f) => f === null)) dynamic('dynamic-plural');
        else addKey(results.plurals, forms.join('|'), node);
        walk(node.arguments[0], ctx);
        return;
      }
      walk(node.callee, ctx);
      const skip = ctx.skip || (name !== null && NON_TEXT_CALLS.has(name));
      for (const arg of node.arguments) walk(arg, { ...ctx, skip });
      return;
    }

    if (type === 'JSXAttribute') {
      const attr = node.name?.type === 'JSXIdentifier' ? node.name.name : `${node.name?.namespace?.name}:${node.name?.name?.name}`;
      const skip = NON_TEXT_ATTRS.has(attr) || attr.startsWith('data-') || /ClassName$/.test(attr);
      if (node.value?.type === 'Literal') {
        if (typeof node.value.value !== 'string') return;
        if (!skip && looksLikeText(node.value.value)) report(node.value, node.value.value, `attr:${attr}`);
        else if (skip && looksLikeProse(node.value.value)) report(node.value, node.value.value, `attr:${attr}?`);
        return;
      }
      walk(node.value, { ...ctx, skip: ctx.skip || skip });
      return;
    }

    if (type === 'JSXText') {
      const text = node.value.replace(/&[a-z]+;/g, ' ');
      if (LETTERS.test(text) && looksLikeJsxText(text)) report(node, node.value, 'jsx-text');
      return;
    }

    if (type === 'Property') {
      const keyName = node.key?.type === 'Identifier' ? node.key.name : typeof node.key?.value === 'string' ? node.key.value : null;
      if (node.computed) walk(node.key, ctx);
      if (keyName !== null && DATA_KEYS.has(keyName)) {
        walk(node.value, { ...ctx, skip: true, identity: true });
        return;
      }
      const skip = ctx.skip || (keyName !== null && NON_TEXT_KEYS.has(keyName));
      walk(node.value, { ...ctx, skip });
      return;
    }

    if (type === 'BinaryExpression' && ['===', '!==', '==', '!=', 'in'].includes(node.operator)) {
      // Comparisons against string constants are identity checks.
      walk(node.left, { ...ctx, skip: true, identity: true });
      walk(node.right, { ...ctx, skip: true, identity: true });
      return;
    }

    if (type === 'SwitchCase') {
      walk(node.test, { ...ctx, skip: true, identity: true });
      for (const stmt of node.consequent) walk(stmt, ctx);
      return;
    }

    if (type === 'MemberExpression') {
      walk(node.object, ctx);
      if (node.computed) walk(node.property, { ...ctx, skip: true, identity: true });
      return;
    }

    if (type === 'Literal') {
      if (typeof node.value !== 'string') return;
      if (!ctx.skip && looksLikeText(node.value)) report(node, node.value, 'string');
      else if (ctx.skip && !ctx.identity && looksLikeProse(node.value)) report(node, node.value, 'string?');
      return;
    }

    if (type === 'TemplateLiteral') {
      const text = node.quasis.map((q) => q.value.cooked ?? '').join('{…}');
      if (!ctx.skip && looksLikeText(text)) report(node, text, 'template');
      else if (ctx.skip && !ctx.identity && looksLikeProse(text)) report(node, text, 'template?');
      for (const expr of node.expressions) walk(expr, ctx);
      return;
    }

    for (const key in node) {
      if (key === 'type' || key === 'start' || key === 'end' || key === 'loc' || key === 'range') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) if (item && typeof item === 'object') walk(item, ctx);
      } else if (child && typeof child === 'object') {
        walk(child, ctx);
      }
    }
  }

  walk(ast, { skip: false });
}

for (const file of targetFiles()) scanFile(file);

const partName = args.includes('--part') ? args[args.indexOf('--part') + 1] : null;

function readJson(file) {
  if (!existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`INVALID JSON ${relative(ROOT, file)}: ${error.message}`);
    process.exitCode = 1;
    return {};
  }
}

/** The shipped dictionary, plus one work-in-progress part when `--part <name>` is given. */
function loadLocale(lang) {
  const dict = readJson(join(LOCALES, `${lang}.json`));
  if (partName) Object.assign(dict, readJson(join(SRC, 'i18n', 'parts', `${partName}.${lang}.json`)));
  return dict;
}

/** `{name}` placeholders and `<tag>` markers must survive translation. */
function placeholders(text) {
  return [...text.matchAll(/\{(\w+)\}|<\/?(\w+)>/g)].map((m) => m[0]).sort().join(' ');
}

if (mode === '--unwrapped') {
  const byFile = new Map();
  for (const item of results.unwrapped) {
    if (!byFile.has(item.file)) byFile.set(item.file, []);
    byFile.get(item.file).push(item);
  }
  for (const [file, items] of byFile) {
    console.log(`\n${file}  (${items.length})`);
    for (const item of items) console.log(`  ${item.line}  [${item.kind}]  ${item.text.slice(0, 110)}`);
  }
  console.log(`\n${results.unwrapped.length} candidate(s) in ${byFile.size} file(s)`);
} else if (mode === '--summary') {
  const byFile = new Map();
  for (const item of results.unwrapped) byFile.set(item.file, (byFile.get(item.file) ?? 0) + 1);
  for (const [file, count] of [...byFile].sort((a, b) => b[1] - a[1])) console.log(`${String(count).padStart(5)}  ${file}`);
  console.log(`\n${results.unwrapped.length} candidate(s) in ${byFile.size} file(s)`);
} else if (mode === '--keys') {
  console.log(JSON.stringify({ texts: [...results.keys.keys()].sort(), plurals: [...results.plurals.keys()].sort() }, null, 2));
} else {
  let failed = false;
  const used = new Set([...results.keys.keys(), ...results.plurals.keys()]);
  for (const lang of ['en', 'de']) {
    const dict = loadLocale(lang);
    const missing = [...used].filter((key) => !(key in dict));
    const unused = Object.keys(dict).filter((key) => !used.has(key));
    const badPlural = [...results.plurals.keys()].filter((key) => key in dict && dict[key].split('|').length !== 2);
    const badParams = [...results.keys.keys()].filter(
      (key) => key in dict && placeholders(key.split('##')[0]) !== placeholders(dict[key]),
    );
    const empty = Object.keys(dict).filter((key) => typeof dict[key] !== 'string' || dict[key].trim() === '');
    console.log(
      `${lang}: ${Object.keys(dict).length} entries, ${missing.length} missing, ${unused.length} unused, ` +
        `${badPlural.length} malformed plurals, ${badParams.length} placeholder mismatches, ${empty.length} empty`,
    );
    for (const key of badParams) console.log(`  PARAMS  ${JSON.stringify(key)} -> ${JSON.stringify(dict[key])}`);
    for (const key of empty) console.log(`  EMPTY   ${JSON.stringify(key)}`);
    if (badParams.length || empty.length) failed = true;
    for (const key of missing.slice(0, 200)) {
      const where = (results.keys.get(key) ?? results.plurals.get(key))[0];
      console.log(`  MISSING ${JSON.stringify(key)}  (${where})`);
    }
    for (const key of badPlural) console.log(`  PLURAL  ${JSON.stringify(key)} -> ${JSON.stringify(dict[key])} (expected "one|other")`);
    if (args.includes('--list-unused') && !partName) for (const key of unused) console.log(`  UNUSED  ${JSON.stringify(key)}`);
    if (missing.length || badPlural.length) failed = true;
  }
  const dynamic = results.unwrapped.filter((item) => item.kind.startsWith('dynamic-'));
  for (const item of dynamic) console.log(`  DYNAMIC ${item.file}:${item.line}  ${item.text}`);
  if (dynamic.length) failed = true;
  console.log(`${used.size} source text(s) in use`);
  if (failed) process.exit(1);
}
