import { spawn } from 'node:child_process';
import { readdirSync,readFileSync,mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const out=join('runs','live-recovery-'+Date.now());
mkdirSync(out,{recursive:true});
function launch(){
  const child=spawn(process.execPath,['cli.mjs','live','reference/locales',out],{stdio:'inherit',windowsHide:true});
  const done=new Promise(resolve=>child.once('exit',code=>resolve(code)));
  return {child,done};
}
function events(){
  try{
    const path=join(out,'live');
    return readFileSync(join(path,readdirSync(path)[0],'events.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  } catch{return []}
}
const a=launch();
console.log(new Date().toISOString(),out,'running');
const limit=Date.now()+125000;
while(!events().at(-1)?.next?.includes('repair')){
  if(a.child.exitCode!=null || Date.now()>limit)throw Error('Missed boundary');
  await sleep(30);
}
console.log(new Date().toISOString(),'Triage saved. Stopping real workflow',a.child.pid);
assert.ok(a.child.kill('SIGKILL'));
await a.done;
console.log(new Date().toISOString(),'Restarting from disk');
assert.equal(await launch().done,0);
const log=events();
console.log(log);
assert.equal(log.filter(x=>x.next?.includes('triage')).length,1);
assert.equal(log.filter(x=>x.next?.includes('repair')).length,1);
assert.equal(log.filter(x=>x.kind==='resume').length,1);
assert.equal(log.at(-1).candidates,1);
console.log('Verified live recovery');
