import { writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';

const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const number = n => n.toLocaleString('en-US');
const title = f => esc(f.file.replace(/\.json$/,'') + ' / ' + f.path.join('.'));
const same = (p,f) => p.file === f.file && isDeepStrictEqual(p.path,f.path) && p.before === f.before;
function card(f,patches) {
  const patch = patches.find(p => same(p,f));
  if (patch) return `<article><small>${title(f)}</small><h3>One token changed</h3>
    <div class="split"><div><label>Original render</label><p dir="auto">${esc(patch.renderedBefore)}</p></div>
    <div class="fixed"><label>Verified render</label><p dir="auto">${esc(patch.renderedAfter)}</p></div></div>
    <code>${esc(f.actual.join(', '))} → ${esc(f.expected.join(', '))}</code>
    <span> &nbsp; Same words, same punctuation. Only the variable changed.</span></article>`;
  return `<details><summary>${title(f)}</summary><p dir="auto">${esc(f.before)}</p><code>Expected · ${esc(f.expected.join(', ') || 'none')} &nbsp; Received · ${esc(f.actual?.join(', ') || 'none')}</code><p>Ask a translator to check the wording and the position of each value.</p></details>`;
}
function backlog(history) {
  if (!history.length) return '';
  return '<h2>Editor handoff</h2>'+history.map(entry =>
    `<details><summary>Round ${entry.round} · ${esc(entry.files.join(' / '))}</summary>
    <p>${esc(entry.time)} · ${esc(entry.status)}</p><ol>${entry.priorities.map(item =>
      `<li>${esc(item.key)} · ${esc(item.files.join(', '))}</li>`).join('')}</ol></details>`).join('');
}
export function render({audit,patches,gate,mode,stamp,rounds=1,history=[]}) {
  const fixed = audit.findings.filter(f=>patches.some(p=>same(p,f)));
  const held = audit.findings.filter(f=>!fixed.includes(f));
  const stats = [[audit.files.length,'Locales'],[audit.keys * audit.files.length,'Key checks'],[fixed.length,'Verified proposals'],[held.length,'For review']];
  const rows = audit.files.map(file=>[file,audit.fallbacks.filter(f=>f.file===file).length,audit.findings.filter(f=>f.file===file).length]);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
  <title>MozhiShift · Morning report</title><style>
  *{box-sizing:border-box}body{margin:0;background:#f6f5ef;color:#172f32;font:16px/1.55 system-ui,sans-serif}
  main,header{max-width:970px;margin:auto;padding:28px 30px}header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}
  .top{background:#103338;color:white}b{font-size:21px}i{color:#acf3bf;font-style:normal}h1,h2,h3,p{margin:0 0 12px}h1{font:normal clamp(40px,6vw,72px)/1.06 Georgia,serif;letter-spacing:-2px;margin:12px 0 20px}h2{margin-top:30px;font-size:22px}
  label,small{font:600 12px/1.6 Consolas,monospace;letter-spacing:1px;text-transform:uppercase;overflow-wrap:anywhere}
  section,.split{display:grid;grid-template-columns:repeat(4,1fr);gap:15px}
  section{border-block:1px solid #486b69;padding:20px 0;margin:28px 0 6px}strong{display:block;font:500 32px/1.3 system-ui}
  article,details{background:white;border:1px solid #dedfd7;border-radius:12px;padding:17px 20px;margin:8px 0;overflow-wrap:anywhere}
  .split{grid-template-columns:1fr 1fr;margin:16px 0}.split div{background:#fff1de;padding:16px;border-radius:8px}.split .fixed{background:#d9f5e6}
  .split p{margin:8px 0;font-size:19px}span{font-size:14px;color:#455f60}summary{cursor:pointer;font-weight:600}
  code{color:#015745;background:#e7f5f0;padding:3px 6px;border-radius:4px}table{border-collapse:collapse;width:100%;text-align:left}td,th{border-bottom:1px solid #dadfdc;padding:6px}footer{padding-top:26px;overflow-wrap:anywhere}
  @media(max-width:600px){section{grid-template-columns:1fr 1fr}.split{grid-template-columns:1fr}main,header{padding:20px}article,details{padding:14px}}
  </style><body><div class="top"><header><b><i>மொ</i> &nbsp; MozhiShift</b><small>${esc(mode)}</small></header>
  <main><small>Morning report &nbsp; / &nbsp; ${esc(stamp)}</small><h1>What got lost<br>in translation?</h1>
  <p>${number(audit.findings.length)} messages differ from their English variable contract. No changes were merged.</p>
  <section>${stats.map(([n,t])=>`<div><strong>${number(n)}</strong>${t}</div>`).join('')}</section></main></div>
  <main><small>SonarQube · main · ${esc(gate.decision)}</small><p>${esc(gate.reason || gate.status)} · ${esc(gate.revision?.slice(0,10) || 'No revision')} · Candidate patches require their own checks.</p>
  ${fixed.map(f=>card(f,patches)).join('')}
  <h2>Translator review · ${held.length}</h2>${held.map(f=>card(f,patches)).join('')}
  ${backlog(history)}
  <h2>Coverage</h2><details><summary>${number(audit.fallbacks.length)} empty or missing entries use English fallback</summary>
  <table><thead><tr><th>Locale</th><th>Fallbacks</th><th>Mismatches</th></tr></thead><tbody>
  ${rows.map(([file,n,m])=>`<tr><td>${esc(file)}</td><td>${n}</td><td>${m}</td></tr>`).join('')}</tbody></table></details>
  <footer><span>Latest snapshot · ${rounds} completed check(s) · Counts refer to the last snapshot only.<br>Review each proposed change before applying it. Wording, grammar and translation quality require human judgment.</span></footer></main></body></html>`;
}
export async function publishReport(file, data) { await writeFile(file, render(data)); }
