import { runBatch } from './batch.mjs';
import { join } from 'node:path';

const [mode, dir, out = 'runs'] = process.argv.slice(2);
try {
  const { provider, summary, batch } = await runBatch({ mode, dir, out });
  console.log({ provider, summary, report: join(out, mode, batch, 'report.json') });
} catch {
  console.error('Audit failed. Check mode (offline/live), catalogs, output permissions and provider.');
  process.exitCode = 1;
}
