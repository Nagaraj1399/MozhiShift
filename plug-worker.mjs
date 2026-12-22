import { runBatch } from './batch.mjs';
import { smokeDouble } from './agents.mjs';
import { runDirectory } from './run-storage.mjs';

const out = await runDirectory(process.argv[2]);
await runBatch({ mode: 'offline', out, async testDouble(role, facts) {
  if (role === 'repair') {
    process.send('repair');
    await new Promise(() => setInterval(() => {}, 1000));
  }
  return smokeDouble(role, facts);
} });
