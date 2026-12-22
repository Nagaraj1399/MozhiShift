import { runBatch } from './batch.mjs';
import { smokeDouble } from './agents.mjs';

await runBatch({ mode: 'offline', out: process.argv[2], async testDouble(role, facts) {
  if (role === 'repair') {
    process.send('repair');
    await new Promise(() => setInterval(() => {}, 1000));
  }
  return smokeDouble(role, facts);
} });
