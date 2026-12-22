// Run only from a trusted, reviewed checkout. A normal invocation is read-only.
import {execFileSync} from 'node:child_process';
import {gitPath} from './gate.mjs';
import {evaluatePr} from './gate-pr.mjs';
import {inputs, verifyOverlay} from './overlay.mjs';
import {review, tirion} from '../agents.mjs';

const project = 'Nagaraj1399/MozhiShift';
const gh = process.platform === 'win32' ? 'C:/Program Files/GitHub CLI/gh.exe' : '/usr/bin/gh';
const options = {encoding:'utf8', windowsHide:true, timeout:60000, stdio:['ignore','pipe','pipe']};
const git = (...args) => execFileSync(gitPath(process.platform),args,options).trim();
function api(path, ...args) {
  return JSON.parse(execFileSync(gh,['api','--hostname','github.com','repos/'+project+'/'+path,...args],options));
}
function ensure(condition, reason) {
  if (!condition) throw Error(reason);
}
function clean(head,base) {
  ensure(git('rev-parse','HEAD')===head && !git('status','--porcelain'),'Use a clean checkout of the reviewed head');
  ensure(git('merge-base',head,base)===base,'Update branch and retest against main');
}
function check(number,head,base) {
  clean(head,base);
  const pr=api('pulls/'+number);
  ensure(pr.number===number,'Wrong pull request');
  const checks=api('commits/'+head+'/check-runs?filter=latest&check_name=SonarCloud%20Code%20Analysis');
  const result=evaluatePr(pr,checks,head,base);
  ensure(result.decision==='PASS',result.reason);
  return result.checkId;
}

async function reprove() {
  const {source,candidate}=await inputs();
  const checkpoints=[];
  const changes=await review([source],tirion,undefined,async event=>{
    if (event.kind==='workflow.checkpointed') checkpoints.push(event.checkpoint.nextNodeIds);
  });
  ensure(changes.length===1 && changes[0].id===0,'Tirion withheld the repair');
  const {from,to}=changes[0];
  const patch=verifyOverlay(source,candidate,{from,to});
  return {from,to,rendered:patch.renderedAfter,checkpoints};
}

async function run() {
  const [id,head,base,action,...extra]=process.argv.slice(2);
  ensure(/^[1-9][0-9]{0,8}$/.test(id) && [head,base].every(s=>/^[a-f0-9]{40}$/.test(s)) &&
    (!action || action==='--merge') && !extra.length,'Expected PR number, head SHA, main SHA and optional --merge');
  const number=Number(id);
  const checkId=check(number,head,base);
  const tests=['tests.mjs','ops/gate.test.mjs','ops/report.test.mjs','ops/gate-pr.test.mjs','ops/overlay.test.mjs'];
  execFileSync(process.execPath,['--test',...tests],{...options,timeout:180000});
  const proof=await reprove();
  ensure(check(number,head,base)===checkId,'SonarQube analysis changed during review');
  const receipt={project,number,head,base,checkId,tests:'PASS',proof,decision:'PASS'};
  console.log(JSON.stringify({...receipt,time:new Date().toISOString()}));
  if (action==='--merge') {
    const result=api('pulls/'+number+'/merge','--method','PUT','-f','sha='+head,'-f','merge_method=merge');
    ensure(result.merged===true,'GitHub declined the merge');
    console.log(JSON.stringify({number,merged:true,sha:result.sha,time:new Date().toISOString()}));
  }
}

try { await run(); }
catch (error) {
  const reason=error.code || error.status ? 'A check or command failed. Verify Git, gh, tests and Tirion.' : error.message;
  console.error(JSON.stringify({decision:'HOLD',reason}));
  process.exitCode=1;
}
