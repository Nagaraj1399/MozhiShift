import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluatePr} from './gate-pr.mjs';

const sha = 'a'.repeat(40);
const base = 'b'.repeat(40);
const url = 'https://sonarcloud.io/dashboard?id=Nagaraj1399_MozhiShift&pullRequest=42';

function fixture() {
  const side = (sha, ref) => ({sha, ref, repo: {full_name: 'Nagaraj1399/MozhiShift'}});
  const pr = {number: 42, state: 'open', draft: false, mergeable: true, mergeable_state: 'clean',
    head: side(sha, 'feature'), base: side(base, 'main')};
  const run = {id: 73, name: 'SonarCloud Code Analysis', head_sha: sha,
    app: {id: 12526, slug: 'sonarqubecloud'}, status: 'completed', conclusion: 'success', details_url: url};
  return {pr, run, checks: {total_count: 1, check_runs: [run]}};
}

function held(...args) {
  const result = evaluatePr(...args);
  assert.equal(result.decision, 'HOLD');
  assert.equal(result.checkId, null);
  assert.match(result.reason, /\S/);
}

test('passes the exact current official analysis', () => {
  const {pr, checks} = fixture();
  const result = evaluatePr(pr, checks, sha, base);
  assert.equal(result.decision, 'PASS');
  assert.equal(result.checkId, 73);
  assert.match(result.reason, /\S/);
});

for (const patch of [{state: 'closed'}, {draft: true}, {draft: null}, {number: '42'},
  {mergeable: null}, {mergeable: false}, {mergeable_state: 'behind'}, {head: null}, {base: null}]) {
  test(`rejects PR ${JSON.stringify(patch)}`, () => {
    const {pr, checks} = fixture();
    held({...pr, ...patch}, checks, sha, base);
  });
}

for (const side of ['head', 'base']) {
  test(`rejects fork, stale or malformed ${side}`, () => {
    const {pr, checks, run} = fixture();
    const original = pr[side];
    for (const patch of [{repo: {full_name: 'fork/MozhiShift'}}, {repo: null}, {sha: 'c'.repeat(40)}]) {
      pr[side] = {...original, ...patch};
      held(pr, checks, sha, base);
    }
    for (const bad of ['abc', 'g'.repeat(40), sha + '0', null]) {
      pr[side] = {...original, sha: bad};
      run.head_sha = pr.head.sha;
      held(pr, checks, pr.head.sha, pr.base.sha);
    }
  });
}

test('rejects non-main target and malformed or ambiguous responses', () => {
  const {pr, checks, run} = fixture();
  held(null, checks, sha, base);
  for (const response of [null, {}, [run], {check_runs: [run]}, {...checks, total_count: 2},
    ...[null, [], [null], [run, run]].map(check_runs => ({...checks, check_runs})),
    {total_count: 2, check_runs: [run, {...run, id: 74}]}]) held(pr, response, sha, base);
  pr.base.ref = 'develop';
  held(pr, checks, sha, base);
});

for (const patch of [{id: '73'}, {name: 'Other'}, {head_sha: base}, {app: null},
  {app: {id: 1, slug: 'sonarqubecloud'}}, {app: {id: 12526, slug: 'other'}},
  {status: 'in_progress'}, {conclusion: null}, {conclusion: 'failure'}, {conclusion: 'neutral'}]) {
  test(`rejects check ${JSON.stringify(patch)}`, () => {
    const {pr, checks, run} = fixture();
    Object.assign(run, patch);
    held(pr, checks, sha, base);
  });
}

test('rejects malformed, spoofed, unrelated or ambiguous dashboards', () => {
  const {pr, checks, run} = fixture();
  for (const value of [null, 'invalid', url.replace('https', 'http'), url.replace('.io', '.io.example'),
    url.replace('dashboard', 'other'), url.replace('MozhiShift', 'other'), url.replace('42', '43'),
    url.split('&')[0], url + '&id=other', url + '&pullRequest=42']) {
    run.details_url = value;
    held(pr, checks, sha, base);
  }
});
