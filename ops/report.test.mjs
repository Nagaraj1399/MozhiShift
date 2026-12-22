import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audit, prove, rename } from '../audit.mjs';
import { render } from './report.mjs';
import { shortlist, prioritize } from './prioritize.mjs';

test('editor only accepts known distinct fallback keys',async()=>{
  const corpus=await audit('reference/locales');
  const list=shortlist(corpus,['ta-IN.json']);
  assert.equal(list.length,30);
  assert.equal((await prioritize(list,()=>[0,2,5])).length,3);
  await assert.rejects(prioritize(list,()=>[0,2,2]));
  await assert.rejects(prioritize(list,()=>[0,1,32]));
});

test('renders evidence without interpreting catalog markup',async()=>{
  const data=await audit('reference/locales');
  const candidate=data.findings.find(rename);
  data.findings[1].before='<img src=b onerror=boom>';
  const page=render({audit:data,patches:[prove(candidate,rename(candidate))],
    gate:{decision:'HOLD',reason:'waiting'},stamp:'smoke',mode:'offline'});
  assert.match(page,/4096 caracteres/);
  assert.match(page,/Translator review · 6/);
  assert.match(page,/&lt;img/);
  assert.doesNotMatch(page,/<img/);
});
