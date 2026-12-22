import test from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { audit, prove, rename } from './audit.mjs';
import { runBatch } from './batch.mjs';
import { permissionMode, smokeDouble } from './agents.mjs';

test('headless permission selection never defaults to approval', () => {
  assert.equal(permissionMode('--prompt-permission-mode [deny, fail-on-ask]'), 'deny');
  assert.equal(permissionMode('--prompt-permission-mode [allow-and-record, fail-on-ask]\n  --deny-tool'), 'fail-on-ask');
  assert.throws(() => permissionMode('--deny-tool *'));
  assert.equal(permissionMode('  --prompt-permission-mode\t<MODE>\r\n - fail-on-ask: stop\r\n -   deny: refuse'), 'deny');
  assert.equal(permissionMode('--prompt-permission-mode [ fail-on-ask , deny ]'), 'deny');
  assert.throws(() => permissionMode('--prompt-permission-mode-extra [deny]'));
  assert.throws(() => permissionMode('--prompt-permission-mode [deny-all, not-fail-on-ask]\n--other [deny]'));
  assert.equal(permissionMode('--prompt-permission-mode <MODE>\nConfigured deny rules remain denied. Use fail-on-ask.'), 'fail-on-ask');
});

async function temp(t) {
  await mkdir('runs', { recursive: true });
  const dir = await mkdtemp(join('runs', 'test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('nested paths, occurrence counts, arbitrary keys and fallbacks', async t => {
  const dir = await temp(t);
  const en = { 'a.b': '{{x}}{{x}}', a: { b: '{{x}}{{y}}' }, blank: 'a', absent: 'b', bad: '{{x}}{{y}}' };
  const local = { 'a.b': '{{x}}', a: { b: '{{y}}{{x}}' }, blank: ' ', extra: 'z', bad: '{{a}}{{b}}' };
  for (const [file, value] of Object.entries({ en, local })) await writeFile(join(dir, file + '.json'), JSON.stringify(value));
  const result = await audit(dir);
  assert.deepEqual(result.findings.map(f => f.path), [['a.b'], ['bad']]);
  assert.deepEqual(result.findings.map(rename), [null, null]);
  assert.deepEqual(result.fallbacks.map(f => f.reason), ['empty', 'missing']);
  assert.equal(result.extras.length, 1);
});

test('files and placeholder names use case-sensitive ordinal order', async t => {
  const dir = await temp(t);
  for (const file of ['en', 'aa', 'ZZ']) {
    const text = file === 'en' ? '{{a}}{{Z}}{{a}}' : '{{a}}{{b}}{{a}}';
    await writeFile(join(dir, file + '.json'), JSON.stringify({ text }));
  }
  const { files, findings } = await audit(dir);
  assert.deepEqual(files, ['ZZ.json', 'aa.json']);
  assert.deepEqual(findings[0].expected, ['Z', 'a', 'a']);
  assert.deepEqual(findings[0].actual, ['a', 'a', 'b']);
  assert.deepEqual(rename(findings[0]), { from: 'b', to: 'Z' });
});

test('only an exact rename, no prose change or count redistribution', () => {
  const f = { before: '¡Olé!\r\n{{mix}} 🎵', expected: ['max'], actual: ['mix'] };
  assert.equal(prove(f, rename(f)).renderedAfter, '¡Olé!\r\n4096 🎵');
  assert.throws(() => prove(f, { ...rename(f), after: 'edited' }));
  assert.equal(rename({ expected: ['x','x'], actual: ['x','y'] }), null);
});

test('unsafe model output fails closed; retry uses validated triage only', async t => {
  const out = await temp(t);
  const options = { mode: 'offline', out };
  await assert.rejects(runBatch({ ...options, testDouble(role, facts) {
    return role === 'triage' ? smokeDouble(role, facts) : [{ id: 0, from: 'mix', to: 'evil' }];
  } }), /Review failed/);
  const calls = [];
  const report = await runBatch({ ...options, testDouble(role, facts) {
    calls.push(role);
    return smokeDouble(role, facts);
  } });
  assert.deepEqual(calls, ['repair']);
  assert.equal(report.patches.length, 1);
});

test('kill during repair, resume from disk, never repeat completed work', { timeout: 120000 }, async t => {
  const out = await temp(t);
  const child = fork('./plug-worker.mjs', [out], { stdio: ['ignore','ignore','inherit','ipc'] });
  t.after(() => child.kill());
  const exit = once(child, 'exit');
  const [stage] = await Promise.race([once(child, 'message'), exit]);
  assert.equal(stage, 'repair');
  assert.ok(child.kill('SIGKILL'));
  await exit;
  const calls = [];
  const options = { mode: 'offline', out, testDouble(role, facts) {
    calls.push(role);
    return smokeDouble(role, facts);
  } };
  const report = await runBatch(options);
  assert.deepEqual(await runBatch(options), report);
  assert.deepEqual(calls, ['repair']);
  assert.equal(report.files.length, 56);
  assert.equal(report.patches.length, 1);
  const [p] = report.patches;
  assert.equal(p.file, 'es-ES.json');
  assert.deepEqual(p.path, ['chat','errors','promptTooLong']);
  assert.equal(p.after, p.before.replace('{{mix}}', '{{max}}'));
  assert.equal(p.renderedAfter, p.renderedBefore.replace('{{mix}}', '4096'));
  assert.equal(report.findings.filter(f => f.file === 'si-LK.json' && f.status === 'human').length, 6);
  const log = await readFile(join(out, 'offline', report.batch, 'events.jsonl'), 'utf8');
  assert.ok(log.trim().split('\n').map(JSON.parse).some(e => e.kind === 'resume'));
  assert.ok(!log.includes('mix'));
});

test('restrict names and keep outputs inside runs', async t => {
  const {runDirectory,runName,atomic}=await import('./run-storage.mjs');
  const {realpath,symlink}=await import('node:fs/promises');
  const parent=await temp(t);
  const other=await temp(t);
  for(const value of [undefined,'','..','aux','COM1','a/b','a\\b','bad:drive','a'.repeat(81)]) {
    assert.throws(()=>runName(value));
  }
  await assert.rejects(runDirectory('reference'));
  await assert.rejects(runDirectory('runs/../reference'));
  const dir=await runDirectory(parent,'Night_1-a');
  assert.equal(dir,join(await realpath(parent),'Night_1-a'));
  const proof=join(dir,'proof.txt');
  await atomic(proof,'first');
  await atomic(proof,'second');
  assert.equal(await readFile(proof,'utf8'),'second');
  await assert.rejects(runDirectory(proof));
  const link=join(parent,'link');
  await symlink(await realpath(other),link,process.platform==='win32'?'junction':'dir');
  await assert.rejects(runDirectory(link),/Unsafe output/);
});
