const repo = 'Nagaraj1399/MozhiShift';
const positiveId = value => Number.isSafeInteger(value) && value > 0;
const hold = reason => ({decision: 'HOLD', reason, checkId: null});

function current(side, revision) {
  return typeof revision === 'string' && /^[a-f0-9]{40}$/i.test(revision) &&
    side?.sha === revision && side.repo?.full_name === repo;
}

function eligible(pr, sha, base) {
  return positiveId(pr?.number) && pr.state === 'open' && pr.draft === false &&
    current(pr.head, sha) && current(pr.base, base) && pr.base.ref === 'main' &&
    pr.mergeable === true && pr.mergeable_state === 'clean';
}

function dashboard(url, number) {
  if (typeof url !== 'string' || !/^https:\/\/sonarcloud\.io\/dashboard\?[^#\s]+$/.test(url)) return false;
  const params = new URL(url).searchParams;
  return params.getAll('id').length === 1 && params.get('id') === 'Nagaraj1399_MozhiShift' &&
    params.getAll('pullRequest').length === 1 && params.get('pullRequest') === String(number);
}

function official(run, sha) {
  return positiveId(run?.id) && run.name === 'SonarCloud Code Analysis' &&
    run.app?.id === 12526 && run.app.slug === 'sonarqubecloud' && run.head_sha === sha;
}

// Expect the REST response already filtered by check_name and filter=latest.
export function evaluatePr(pr, checks, sha, base) {
  if (!eligible(pr, sha, base)) return hold('Pull request is not current and clean');
  const runs = checks?.check_runs;
  if (checks?.total_count !== 1 || !Array.isArray(runs) || runs.length !== 1) {
    return hold('Expected exactly one latest check');
  }
  const run = runs[0];
  if (!official(run, sha)) return hold('Missing official check for this commit');
  if (!dashboard(run.details_url, pr.number)) return hold('Invalid SonarCloud dashboard');
  if (run.status !== 'completed' || run.conclusion !== 'success') return hold('Check has not succeeded');
  return {decision: 'PASS', reason: 'SonarCloud analysis succeeded', checkId: run.id};
}
