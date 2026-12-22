import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual as equal } from 'node:util';
import { audit, prove } from '../audit.mjs';

// The only supported target is this repository's one-key Spanish overlay.
export function verifyOverlay(source, candidate, directive) {
  const repair = prove(source, directive);
  const expected = {chat:{errors:{promptTooLong:repair.after}}};
  if (source.file !== 'es-ES.json' || !equal(source.path, ['chat','errors','promptTooLong']) ||
      !equal(candidate,expected)) throw Error('Overlay differs from the verified repair');
  return repair;
}

export async function inputs() {
  const data = await audit('reference/locales');
  const source = data.findings.find(f => f.file === 'es-ES.json' &&
    equal(f.path, ['chat','errors','promptTooLong']));
  if (!source) throw Error('Missing original mismatch');
  const candidate = JSON.parse(await readFile('reviewed/es-ES.json','utf8'));
  return {source,candidate};
}
