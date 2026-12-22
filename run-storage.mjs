import { lstat, mkdir, realpath, rename, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';

const root = join(import.meta.dirname, 'runs');
const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';

// Only portable identifiers are valid below runs. Never treat a label as a path.
export function runName(label) {
  if (!label || label.length > 80 || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(label)) {
    throw Error('Invalid run identifier');
  }
  return Array.from(label, ch => {
    const index = alphabet.indexOf(ch);
    if (index < 0) throw Error('Invalid run identifier');
    return alphabet[index];
  }).join('');
}

async function ensureDirectory(path) {
  try {
    await mkdir(path);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw Error('Unsafe output directory');
  return realpath(path);
}

export async function runDirectory(requested, ...children) {
  const location = relative(root, resolve(requested));
  const parts = location ? location.split(sep) : [];
  const names = [...parts, ...children].map(runName);
  let dir = await ensureDirectory(root);
  for (const name of names) dir = await ensureDirectory(join(dir, name));
  return dir;
}

export async function atomic(file, text) {
  const temp = file + '.' + randomUUID() + '.tmp';
  await writeFile(temp, text, { flag: 'wx', flush: true });
  await rename(temp, file);
}
