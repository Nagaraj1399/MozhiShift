import { mkdir, readFile, writeFile, rename as move } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { audit, prove, rename } from './audit.mjs';
import { review, smokeDouble, tirion } from './agents.mjs';

async function atomic(file, text) {
  await writeFile(file + '.tmp', text, { flush: true });
  await move(file + '.tmp', file);
}
async function load(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

export async function runBatch({ dir = 'reference/locales', out = 'runs', mode, testDouble = smokeDouble } = {}) {
  if (!['offline', 'live'].includes(mode)) throw Error('Select offline or live');
  const data = await audit(dir);
  const batch = createHash('sha256').update(JSON.stringify([1, mode, data])).digest('hex');
  const folder = join(out, mode, batch);
  await mkdir(folder, { recursive: true });
  const file = name => join(folder, name);
  const done = await load(file('report.json'));
  if (done) return done;
  const state = await load(file('checkpoint.json')) ?? { events: [] };
  const persist = async () => {
    await atomic(file('checkpoint.json'), JSON.stringify(state));
    await atomic(file('events.jsonl'), state.events.map(e => JSON.stringify(e) + '\n').join(''));
  };
  const record = (kind, detail = {}) => state.events.push({ mode, kind, time: new Date().toISOString(), ...detail });
  if (state.checkpoint) record('resume');
  const onEvent = async event => {
    if (event.kind !== 'workflow.checkpointed') return;
    const { superstep, nextNodeIds, phase } = event.checkpoint;
    // Keep the last replayable boundary: output formatting has no side effects.
    if (!nextNodeIds.length) return;
    state.checkpoint = event.checkpoint;
    record(event.kind, { superstep, phase, next: nextNodeIds });
    await persist();
  };
  let patches = [];
  if (data.findings.some(rename)) {
    try {
      const changes = await review(data.findings, mode === 'live' ? tirion : testDouble, state.checkpoint, onEvent);
      patches = changes.map(({ id, ...change }) => ({ id, ...prove(data.findings[id], change) }));
    } catch {
      record('review.failed');
      await persist();
      throw Error('Review failed; no patches published. Retry the same batch.');
    }
  }
  data.findings.forEach((f, id) => {
    f.id = id;
    f.status = patches.some(p => p.id === id) ? 'candidate' : 'human';
  });
  const summary = { locales: data.files.length, mismatches: data.findings.length,
    missing: data.fallbacks.filter(f => f.reason === 'missing').length,
    empty: data.fallbacks.filter(f => f.reason === 'empty').length,
    candidates: patches.length, human: data.findings.length - patches.length };
  const report = { batch, mode, provider: mode === 'live' ? 'tirion' : 'offline-test-double', summary, ...data, patches };
  await atomic(file('patches.json'), JSON.stringify({ batch, mode, patches }, null, 2));
  if (state.events.at(-1)?.kind !== 'validated') record('validated', summary);
  await persist();
  await atomic(file('report.json'), JSON.stringify(report, null, 2));
  return report;
}
