import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import { runBatch } from '../batch.mjs';
import { mainGate } from './gate.mjs';
import { render } from './report.mjs';
import { shortlist, prioritize } from './prioritize.mjs';

const name = process.argv[2];
if (!/^[a-z0-9_-]{1,50}$/i.test(name || '')) throw Error('Supply a unique shift name, e.g. night-1');
const folder = join('runs','shifts',name);
await mkdir(folder,{recursive:true});
const file = part => join(folder,part);
const now = () => new Date().toISOString();
const interval = 20 * 60 * 1000;
const rounds = 19;
async function save(part,text) {
  await writeFile(file(part+'.tmp'),text,{flush:true});
  await rename(file(part+'.tmp'),file(part));
}
async function readState() {
  try { return JSON.parse(await readFile(file('state.json'),'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return {start:now(),logs:[],completed:[],interruptions:0};
  }
}
const state=await readState();
async function record(kind, fields={}) {
  const entry={time:now(),kind,...fields};
  state.logs.push(entry);
  await save('state.json', JSON.stringify(state));
  await save('shift.jsonl',state.logs.map(e=>JSON.stringify(e)+'\n').join(''));
  console.log(entry.time,kind,fields.round ?? '');
}
async function update(index) {
  const data=await runBatch({mode:'live',out:folder});
  const files=data.files.filter((_,n)=>n % rounds === index);
  const gate=await mainGate();
  await record('audited',{round:index+1,files,gate,batch:data.batch,summary:data.summary});
  const cases=shortlist(data,files);
  let priorities=[];
  let status='completed';
  try { priorities=await prioritize(cases); }
  catch { status='editor unavailable'; }
  const result={round:index+1,time:now(),files,priorities,status,gate,batch:data.batch};
  state.completed.push(result);
  await record('handoff',result);
}
async function publish() {
  const data=await runBatch({mode:'live',out:folder});
  const last=state.completed.at(-1);
  await save('priorities.json',JSON.stringify(state.completed,null,2));
  await save('morning.html',render({audit:data,patches:data.patches,gate:last.gate,
    mode:'Live · Omega + Tirion',stamp:last.time,rounds:state.completed.length,history:state.completed}));
}
async function shift() {
  if (state.finished) return publish();
  if (state.logs.length) state.interruptions++;
  await record(state.interruptions ? 'resume':'start',{start:state.start,interval,rounds,provider:'tirion'});
  while (state.completed.length < rounds) {
    const previous=state.completed.at(-1);
    if (previous) await sleep(Math.max(0,Date.parse(previous.time)+interval-Date.now()));
    const index=state.completed.length;
    await update(index);
    await publish();
  }
  state.finished=now();
  await record('finish',{start:state.start,interruptions:state.interruptions,
    elapsedSeconds:Math.floor((Date.parse(state.finished)-Date.parse(state.start))/1000),
    editorFailures:state.completed.filter(c=>c.status!=='completed').length});
}
await shift();
