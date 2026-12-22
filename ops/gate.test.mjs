import test from 'node:test';
import assert from 'node:assert/strict';
import {gateFor, gitPath} from './gate.mjs';

test('Git uses fixed native paths',()=>{
  assert.equal(gitPath('win32'),'C:/Program Files/Git/cmd/git.exe');
  assert.equal(gitPath('linux'),'/usr/bin/git');
  assert.equal(gitPath('darwin'),'/usr/bin/git');
});
const revision = 'a'.repeat(40);
const probe = async (status, ignoredConditions = false) => gateFor('project',revision,async (api,query)=>{
  if (api === 'project_analyses/search') {
    assert.deepEqual(query,{project:'project',branch:'main',ps:'1'});
    return {analyses:[{key:'scan',revision}]};
  }
  assert.deepEqual(query,{analysisId:'scan'});
  return {projectStatus:{status,ignoredConditions}};
});
test('only current green analysis passes',async()=>{
  assert.equal((await probe('OK')).decision,'PASS');
  for(const status of ['WARN','ERROR','NONE',undefined]) assert.equal((await probe(status)).decision,'HOLD');
  assert.equal((await probe('OK',true)).decision,'HOLD');
});
test('missing or stale analysis and network failure hold',async()=>{
  for(const load of [async()=>({}),async()=>({analyses:[{key:'old',revision:'b'.repeat(40)}]}),async()=>{throw new Error('private information')}]) {
    const result=await gateFor('project',revision,load);
    assert.equal(result.decision,'HOLD');
    assert.doesNotMatch(result.reason,/private/);
  }
});
