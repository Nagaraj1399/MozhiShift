# MozhiShift

**Find lost variables in translated software before the next release.** A Spanish message should show a character limit. Instead it displays `{{mix}}`. The original English catalog asks for `{{max}}`. MozhiShift reproduces the mismatch, proposes a single variable substitution and proves the new message displays **4096** with a sample input.

[Source and license](reference/README.md) · [Live proposal](evidence/first-patch.json) · [Short live run](evidence/first-run.jsonl) · [Tirion build excerpt](evidence/tirion-build-excerpt.txt)

**Try the repair.** Compare the [original Spanish entry](reference/locales/es-ES.json#L723) with [the one-key overlay](reviewed/es-ES.json). Run `node --test ops/overlay.test.mjs` after installing dependencies. The test verifies the number and every surrounding character. The pinned catalogs stay unchanged.

| Pinned input | Outcome of the first live batch |
|---|---|
| 694 English keys × 56 other locales | 38,864 comparisons |
| 7 variable mismatches in nonempty messages | 1 verified Spanish proposal, 6 Sinhala messages for human review |
| 2,968 missing and 8,628 blank entries | Tracked as English fallbacks, separate from mismatches |

## Overnight results · 22–23 December 2026

MozhiShift ran unattended for **6 hours and 5 minutes** from 20:44:49 to 02:49:50 IST. The editor completed all 19 handoffs across 56 locales with zero restarts and zero editor failures. No changes were pushed upstream or merged.

[Full timestamped log](evidence/dec22-live/shift.jsonl) · [Round-by-round results](evidence/dec22-live/README.md) · [Morning report](evidence/dec22-live/morning.html) · [Recovery test in the demo](evidence/dec22-live/demo-recovery.jsonl)

The input catalogs stayed unchanged. Omega reused the [validated batch](evidence/dec22-live/events.jsonl) while the editor [ranked a different group of locales](evidence/dec22-live/priorities.json) each round. Download the HTML report and open it locally to inspect the Spanish proposal and six translator decisions.

The SonarQube check returned HOLD twice. Round 1 received HTTP 404 and round 8 could not reach the service. The remaining 17 checks passed, including the final one. The [current main analysis](https://sonarcloud.io/project/overview?id=Nagaraj1399_MozhiShift) can change after subsequent commits. The log preserves the exact revisions checked during the shift.

## Verify the handoff

1. **Trace one repair.** Follow the [Tirion bridge](agents.mjs) from [Omega's workflow](batch.mjs) to the [rendered example](evidence/dec22-live/patches.json). The repair agent proposes a variable rename. Local validation rejects changes to the surrounding words.
2. **Interrupt the job.** After setup, run `node ops/live-restart.mjs`. Look for the checkpoint with `next: ["repair"]`, then a resume event and validation. The [demo events](evidence/dec22-live/demo-recovery.jsonl) show one transition to repair. The harness uses its own directory.
3. **Check the revision.** Run `npm run gate` on the latest main checkout. The [gate check](ops/gate.mjs) returns a nonzero exit code when the analysis is missing, stale or failing. This check covers MozhiShift. Applying a proposed translation to another project requires review and checks in that project.

## From proposal to pull request

After the overnight run, a [separate live Omega job](evidence/overlay-run.jsonl) reproduced the repair through Tirion. The overlay is a small, reviewable example for this repository. It contains only the Spanish message. All six Sinhala cases stay with a translator.

For an open MozhiShift PR, use a trusted checkout of the exact reviewed commit. Authenticate GitHub CLI and Tirion first. The release command reads GitHub with the Windows default GitHub CLI installation or `/usr/bin/gh` on Linux.

```sh
npm run review -- PR_NUMBER HEAD_SHA MAIN_SHA
```

Replace the arguments with the PR number and full 40-character commit IDs. The command checks the official SonarQube Cloud GitHub App, repository, PR number, project, check status and head SHA. It runs the tests, then asks Omega to send the source mismatch through Tirion triage and repair again. The resulting message must match the overlay exactly. The command checks the PR and the same analysis once more before it returns a receipt.

The default command does not publish anything. An authorized maintainer can append `--merge` for a reviewed PR. GitHub receives the tested head SHA as a merge condition. Missing evidence, a changed head, a draft or a failed check stops this command. This is a local release command, not a repository-wide branch protection rule. It does not grant access to Excalidraw.

## Run from a clean checkout

Install Node.js 22.18+ and run `npm ci`. Run `npm test` and `npm run demo` without credentials. For live operation, install [Tirion](https://github.com/tirioncode/tirion), complete `tirion auth login --setup` and check `tirion doctor`. Model usage counts against your provider plan. Set TIRION_BIN if the executable is outside PATH. The examples use PowerShell.

```powershell
npm run live
npm run gate
npm run shift -- night-1
```

Use a fresh shift name for a fresh run. The gate reads Git from C:/Program Files/Git/cmd/git.exe on Windows and /usr/bin/git on Linux or macOS. Run one writer at a time, on an awake workstation. The long command performs 19 scheduled checks separated by 20 minutes, spanning at least six hours. It rechecks the pinned local catalogs for changes, reuses completed Omega batches, reads SonarQube Cloud and works through different locale groups. A third Omega agent uses Tirion to prioritize untranslated errors and actions for human review. It receives constrained key labels and counts. See `runs/shifts/night-1/morning.html`, `shift.jsonl`, `priorities.json` and the per-batch live subdirectory. A model failure is recorded. A stopped shift can resume using the same name, with interruptions disclosed. Keep the six-hour evidence run uninterrupted and perform the crash demo separately. Never start two processes with the same shift name.

### Quality controls

`npm run gate` reads the latest main analysis using SONAR_PROJECT_KEY (default Nagaraj1399_MozhiShift). Use SONAR_TOKEN only as a private process environment variable if needed. Missing analysis, wrong revision, ignored conditions, unavailable API and non-OK status hold approval. This check concerns the project commit only. A candidate for another repository needs its own tests and gate on that revision. The agent never publishes a patch automatically. Import the GitHub project into SonarQube Cloud, enable analysis and keep the event quality gate unchanged.

### Reproduce recovery

Run `node --test --test-name-pattern="kill during repair" tests.mjs` to kill a real worker during an offline test and verify the completed step is skipped. For a live demonstration use `node cli.mjs live reference/locales runs/crash-proof`. Once the events file shows repair is next, interrupt the process and rerun the same command. Inspect events.jsonl for resume and the absence of repeated completed triage. Use a new output directory if the original job already finished.

### Authorship

Built for [Night Shift](https://www.wemakedevs.org/hackathons/nightshift). Sonar Tirion was the primary coding agent. It wrote the catalog auditor, Omega agent bridge, workflow checkpoints, CLI, recovery worker, core tests, technical notes and the [PR decision logic](ops/gate-pr.mjs) with its tests. Codex assisted research, fixtures, troubleshooting, the scheduled editor, gate integration, release command, report presentation, extra tests, packaging and verification. The implementation follows the [Omega checkpoint recipe](https://github.com/future-agi/omega/tree/main/examples/cookbook/39-crash-safe-workflow). Excalidraw dictionaries retain their own MIT license. The repository has no employment data, keys or local model sessions.

## Technical notes


Read-only runtime-variable audit for the pinned Excalidraw MIT catalogs or a trusted directory of UTF-8 JSON catalogs. Run from the repository root with Node 22.18+ and the locked npm dependencies (Omega Core 1.9.0).

```powershell
npm test
npm run demo
npm run demo -- .\my-locales .\runs\smoke
```

Demo and tests use a deterministic **offline test double**, not AI evidence. The tests kill a real child during repair and verify that the next process resumes without calling triage again. These two commands do not start the scheduler.

## Batch interface

```js
import { runBatch } from './batch.mjs';
const report = await runBatch({ mode: 'offline', dir: 'reference/locales', out: 'runs' });
console.log(report.summary);
```

Specify `offline` for smoke tests or `live` for real review. For live use only, configure a trusted native Tirion executable on PATH or set `TIRION_BIN` to its absolute executable path (not a shell command). `node cli.mjs live .\my-locales .\runs` can incur model charges. Tirion must advertise `deny` or `fail-on-ask` for `--prompt-permission-mode` in `--help`. The bridge runs without a shell, requests manual access, denies `*` tools, sends JSON on stdin, discards stderr and enforces a 90-second process deadline. Unsupported flags, malformed replies and unsafe proposals fail closed, never switching to the double. The two repair roles receive numeric finding IDs and variable-name arrays only.

Each directory needs `en.json` with string leaves; other `.json` files are translations. Paths are arrays so literal dots in keys remain distinct. Tokens are case-sensitive `{{name}}` with ASCII word characters, dots or hyphens. Sorted arrays retain duplicates. Missing and null/blank translations are separate fallback reasons. Only one unexpected singleton replacing one absent singleton is eligible. Omega triage selects IDs; validated facts for those IDs feed Omega repair. The validator accepts exact rename directives only, constructs the replacement locally and checks occurrence counts and numeric rendering. Missing variables and ambiguous cases stay with humans. Batches with no eligible change skip inference.

## Outputs and recovery

Use one writer per batch. Choose an output directory inside the project runs folder. Each subfolder name must contain 1–80 ASCII letters, digits, underscores or hyphens. Linked directories are refused. Under `<out>/<mode>/<audit-hash>/`:

- `report.json` is the completion marker and renderer input: `summary`, `files`, `keys`, `fallbacks`, `extras`, `findings` and `patches`. Treat every catalog-derived field as untrusted text; escape it in HTML.
- `patches.json` contains review candidates with file, path, before/after strings, sentinel values and both renders. For example, Spanish `chat.errors.promptTooLong` leaves `{{mix}}` unresolved before repair and renders `4096` after substituting `{{max}}`.
- `checkpoint.json` stores the last replayable Omega boundary and sanitized event history. `events.jsonl` projects that history without prompts or translations. Writes use flushed temporary files and awaited same-directory renames.

Repeat the same invocation after interruption. Completed audit results are reused; otherwise `runner.resume` continues from the saved superstep. An interrupted, not-yet-checkpointed model request may run again. Use a different output root for an independent run. A watcher should serialize calls, consume only completed reports, and treat rejection (CLI exit 1) as an incomplete audit, not a clean gate. Findings themselves do not set a failing exit code.

### Live recovery evidence

[Recorded Omega events](evidence/live-recovery.jsonl) show triage, repair, resume, final and validation in a separate live test. Run `node ops/live-restart.mjs` from the repository root with a configured Tirion CLI to reproduce it. The harness kills only its own Node workflow child after the triage checkpoint, relaunches the workflow and checks the step counts. A model request already in flight may finish or be retried. This short test is independent of overnight evidence.
