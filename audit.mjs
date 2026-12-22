import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';

const token = /\{\{([\w.-]+)\}\}/g;
const ordinal = (a, b) => Number(a > b) - Number(a < b);
const names = text => Array.from(text.matchAll(token), m => m[1]).sort(ordinal);

function flatten(value, path = [], map = new Map()) {
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) flatten(child, [...path, key], map);
  } else map.set(JSON.stringify(path), value);
  return map;
}

export async function audit(dir) {
  const files = (await readdir(dir)).filter(f => f.endsWith('.json') && f !== 'en.json').sort(ordinal);
  const load = async file => flatten(JSON.parse(await readFile(join(dir, file), 'utf8')));
  const base = await load('en.json');
  const fallbacks = [], findings = [], extras = [];
  for (const file of files) {
    const local = await load(file);
    for (const [key, source] of base) {
      if (typeof source !== 'string') throw Error('Expected string source leaves');
      const before = local.get(key);
      const location = { file, path: JSON.parse(key) };
      if (!local.has(key) || before === null || (typeof before === 'string' && !before.trim())) {
        fallbacks.push({ ...location, reason: local.has(key) ? 'empty' : 'missing' });
        continue;
      }
      const expected = names(source);
      const actual = typeof before === 'string' ? names(before) : null;
      if (!equal(expected, actual)) findings.push({ ...location, before, expected, actual });
    }
    for (const key of local.keys()) if (!base.has(key)) extras.push({ file, path: JSON.parse(key) });
  }
  return { files, keys: base.size, fallbacks, findings, extras };
}

export function rename({ expected, actual }) {
  if (!actual || expected.length !== actual.length) return null;
  const missing = expected.filter(n => !actual.includes(n));
  const extra = actual.filter(n => !expected.includes(n));
  if (missing.length !== 1 || extra.length !== 1) return null;
  const [from] = extra, [to] = missing;
  return equal(actual.map(n => n === from ? to : n).sort(ordinal), expected) ? { from, to } : null;
}

export function prove(finding, proposal) {
  const change = rename(finding);
  if (!change || !equal(change, proposal)) throw Error('Invalid proposal');
  const { file, path, before, expected } = finding;
  const after = before.replace(`{{${change.from}}}`, `{{${change.to}}}`);
  const values = Object.fromEntries([...new Set(expected)].map((n, i) => [n, 4096 + i]));
  const render = text => text.replace(token, (raw, n) => Object.hasOwn(values, n) ? values[n] : raw);
  const renderedBefore = render(before), renderedAfter = render(after);
  if (!equal(names(after), expected) || names(renderedAfter).length ||
      renderedBefore.replace(`{{${change.from}}}`, String(values[change.to])) !== renderedAfter ||
      renderedBefore === renderedAfter) throw Error('Render proof failed');
  return { file, path, before, after, values, renderedBefore, renderedAfter };
}
