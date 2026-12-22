import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export async function sonar(path, params) {
  const endpoint = new URL('/api/' + path, 'https://sonarcloud.io');
  endpoint.search = new URLSearchParams(params);
  const token = process.env.SONAR_TOKEN;
  const result = await fetch(endpoint, {
    redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: token ? {Authorization: 'Bearer ' + token} : {}
  });
  if (!result.ok) throw new Error('SonarQube HTTP ' + result.status);
  return result.json();
}

// Never approve a local patch from the green status of an unrelated commit.
export async function gateFor(project, revision, read = sonar) {
  const identity = {project, revision, branch: 'main'};
  const hold = reason => ({...identity, decision: 'HOLD', reason});
  if (!project || !/^[a-f0-9]{40}$/.test(revision)) return hold('Missing project or commit');
  try {
    const {analyses} = await read('project_analyses/search', {project, branch: 'main', ps: '1'});
    const current = analyses?.[0];
    if (!current?.key || current.revision !== revision) return hold('No current main analysis for this commit');
    const {projectStatus} = await read('qualitygates/project_status', {analysisId: current.key});
    if (!projectStatus?.status || projectStatus.ignoredConditions === true) return hold('Incomplete gate evidence');
    return {...identity, analysis: current.key, analyzedAt: current.date, status: projectStatus.status,
      decision: projectStatus.status === 'OK' ? 'PASS' : 'HOLD',
      failed: (projectStatus.conditions || []).filter(c => c.status !== 'OK').map(c => c.metricKey)};
  } catch (error) {
    return hold(error.message.startsWith('SonarQube HTTP') ? error.message : 'SonarQube unavailable');
  }
}

export const gitPath = platform => platform === 'win32' ? 'C:/Program Files/Git/cmd/git.exe' : '/usr/bin/git';

export async function mainGate() {
  const revision = execFileSync(gitPath(process.platform), ['rev-parse','HEAD'], {encoding:'utf8'}).trim();
  const project = process.env.SONAR_PROJECT_KEY || 'Nagaraj1399_MozhiShift';
  return gateFor(project, revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gate = await mainGate();
  console.log(JSON.stringify(gate,null,2));
  if (gate.decision !== 'PASS') process.exitCode = 1;
}
