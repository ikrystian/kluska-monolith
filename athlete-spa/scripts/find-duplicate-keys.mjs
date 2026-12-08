#!/usr/bin/env node
/**
 * Finds duplicate JSON keys in locale files (which JSON.parse silently overwrites).
 *
 * Usage:
 *   node scripts/find-duplicate-keys.mjs
 *   node scripts/find-duplicate-keys.mjs path/to/file.json ...
 */
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_FILES = [
  resolve(ROOT, 'src/i18n/locales/de.json'),
  resolve(ROOT, 'src/i18n/locales/en.json'),
];

function findDuplicateKeysInJson(source, fileLabel) {
  let pos = 0;
  let line = 1;
  const len = source.length;

  function skipWhitespace() {
    while (pos < len) {
      const ch = source.charCodeAt(pos);
      if (ch === 10) {
        line += 1;
        pos += 1;
      } else if (ch === 32 || ch === 9 || ch === 13) {
        pos += 1;
      } else {
        break;
      }
    }
  }

  function syntaxError(message, atLine = line) {
    return new SyntaxError(`${fileLabel}:${atLine}: ${message}`);
  }

  function readString() {
    const startPos = pos;
    const startLine = line;
    pos += 1; // opening quote
    while (pos < len) {
      const ch = source.charCodeAt(pos);
      if (ch === 34) {
        pos += 1;
        const raw = source.slice(startPos, pos);
        try {
          return { value: JSON.parse(raw), line: startLine };
        } catch (err) {
          throw syntaxError(`Invalid string literal: ${err.message}`, startLine);
        }
      }
      if (ch === 92) {
        pos += 2;
        continue;
      }
      if (ch < 32) {
        throw syntaxError('Unescaped control character in string', startLine);
      }
      pos += 1;
    }
    throw syntaxError('Unterminated string literal', startLine);
  }

  function readPrimitive() {
    const startPos = pos;
    const startLine = line;
    while (pos < len) {
      const ch = source[pos];
      if (ch === ',' || ch === '}' || ch === ']' || /\s/.test(ch)) break;
      pos += 1;
    }
    const raw = source.slice(startPos, pos);
    try {
      return JSON.parse(raw);
    } catch {
      throw syntaxError(`Unexpected token ${JSON.stringify(raw)}`, startLine);
    }
  }

  const duplicates = [];

  function parseValue(path) {
    skipWhitespace();
    if (pos >= len) throw syntaxError('Unexpected end of JSON input');
    const ch = source[pos];
    if (ch === '{') return parseObject(path);
    if (ch === '[') return parseArray(path);
    if (ch === '"') return readString().value;
    return readPrimitive();
  }

  function parseArray(path) {
    pos += 1; // '['
    skipWhitespace();
    const arr = [];
    if (source[pos] === ']') {
      pos += 1;
      return arr;
    }
    let index = 0;
    while (true) {
      arr.push(parseValue(`${path}[${index}]`));
      index += 1;
      skipWhitespace();
      if (source[pos] === ',') {
        pos += 1;
        continue;
      }
      if (source[pos] === ']') {
        pos += 1;
        return arr;
      }
      throw syntaxError(`Expected ',' or ']' in array, got ${JSON.stringify(source[pos] ?? 'EOF')}`);
    }
  }

  function parseObject(path) {
    pos += 1; // '{'
    skipWhitespace();
    const seen = new Map();
    const obj = Object.create(null);

    if (source[pos] === '}') {
      pos += 1;
      return obj;
    }

    while (true) {
      skipWhitespace();
      if (source[pos] !== '"') {
        throw syntaxError(`Expected object key string, got ${JSON.stringify(source[pos] ?? 'EOF')}`);
      }
      const { value: key, line: keyLine } = readString();
      skipWhitespace();
      if (source[pos] !== ':') {
        throw syntaxError(`Expected ':' after key ${JSON.stringify(key)}`);
      }
      pos += 1;

      const childPath = path ? `${path}.${key}` : key;
      const val = parseValue(childPath);
      obj[key] = val;

      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push({ line: keyLine, value: val });

      skipWhitespace();
      if (source[pos] === ',') {
        pos += 1;
        continue;
      }
      if (source[pos] === '}') {
        pos += 1;
        break;
      }
      throw syntaxError(`Expected ',' or '}' in object, got ${JSON.stringify(source[pos] ?? 'EOF')}`);
    }

    for (const [key, occurrences] of seen) {
      if (occurrences.length > 1) {
        duplicates.push({ path, key, occurrences });
      }
    }

    return obj;
  }

  parseValue('');
  skipWhitespace();
  if (pos < len) {
    throw syntaxError(`Unexpected trailing content ${JSON.stringify(source[pos])}`);
  }

  return duplicates;
}

const cliFiles = process.argv.slice(2).map((p) => resolve(process.cwd(), p));
const files = cliFiles.length > 0 ? cliFiles : DEFAULT_FILES;

let totalDuplicates = 0;

for (const file of files) {
  const label = relative(ROOT, file) || file;
  const content = readFileSync(file, 'utf8');
  const duplicates = findDuplicateKeysInJson(content, label);

  if (duplicates.length === 0) {
    console.log(`${label}: brak powtorzonych kluczy`);
    continue;
  }

  totalDuplicates += duplicates.length;
  console.log(`${label}: znaleziono ${duplicates.length} powtorzonych kluczy:`);
  for (const dup of duplicates) {
    const scope = dup.path ? ` (obiekt: ${dup.path})` : '';
    console.log(`  ${JSON.stringify(dup.key)}${scope}`);
    for (const occ of dup.occurrences) {
      console.log(`    linia ${occ.line}: ${JSON.stringify(occ.value)}`);
    }
  }
}

if (totalDuplicates > 0) {
  process.exit(1);
}
