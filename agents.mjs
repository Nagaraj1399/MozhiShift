import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { isDeepStrictEqual as equal } from 'node:util';
import { AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, defineWorkflow,
  agentStep, inputStep, outputStep } from '@future-agi/omega-core';
import { rename } from './audit.mjs';

const instructions = {
  triage: 'Return only JSON array of integer ids eligible for one unique variable substitution. Require equal occurrence counts, one unexpected name occurring once and one absent expected name occurring once. Exclude missing, ambiguous and invalid cases.',
  repair: 'Return only a JSON array of {"id":integer,"from":unexpectedName,"to":requiredName} for every supplied case. Correct the actual multiset to expected by changing one variable.'
};

export function permissionMode(help) {
  const section = help.split('--prompt-permission-mode').at(1)?.split(/\n\s+--/)[0] ?? '';
  if (/(?:\[|,)\s*deny\s*(?:,|\])|^\s*-\s+deny:/m.test(section)) return 'deny';
  if (section.includes('fail-on-ask')) return 'fail-on-ask';
  throw Error('Cannot confirm unattended denial support');
}

export async function tirion(role, facts, brief = instructions[role]) {
  const bin = process.env.TIRION_BIN || 'tirion';
  const { stdout } = await promisify(execFile)(bin, ['--help'], {
    shell: false, windowsHide: true, timeout: 10000, killSignal: 'SIGKILL'
  });
  const permission = permissionMode(stdout);
  return new Promise((resolve, reject) => {
    const child = spawn(bin, [
      '--access', 'manual', '--prompt-permission-mode', permission, '--timeout', '70', '--deny-tool', '*', '--quiet', '--prompt', '-'
    ], { shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let output = '';
    const fail = () => {
      clearTimeout(timer);
      child.kill('SIGKILL');
      reject(Error('Tirion failed'));
    };
    const timer = setTimeout(fail, 90000);
    child.on('error', fail);
    child.stdin.on('error', fail);
    child.stdout.setEncoding('utf8').on('data', chunk => {
      output += chunk;
      if (output.length > 65536) fail();
    });
    child.once('close', code => {
      clearTimeout(timer);
      if (code !== 0) return fail();
      try { resolve(JSON.parse(output)); } catch { fail(); }
    });
    child.stdin.end(JSON.stringify({ instructions: brief, facts }));
  });
}

export function smokeDouble(role, facts) {
  return role === 'triage' ? facts.filter(rename).map(f => f.id)
    : facts.map(f => ({ id: f.id, ...rename(f) }));
}

export async function review(findings, ask, checkpoint, onEvent) {
  const facts = findings.map(({ expected, actual }, id) => ({ id, expected, actual }));
  const provider = {
    id: ask === tirion ? 'tirion' : 'offline-test-double', supports: ['text'],
    async generate(request) {
      const message = request.messages.findLast(m => m.role === 'user').content;
      const role = message.startsWith('triage:') ? 'triage' : 'repair';
      const input = JSON.parse(message.slice(role.length + 1));
      const answer = await ask(role, input);
      if (!Array.isArray(answer)) throw Error('Expected array');
      let content;
      if (role === 'triage') {
        if (new Set(answer).size !== answer.length || answer.some(id =>
          !Number.isInteger(id) || !facts[id] || !rename(facts[id]))) throw Error('Unsafe selection');
        content = answer.map(id => facts[id]);
      } else {
        const expected = input.map(f => ({ id: f.id, ...rename(f) }));
        if (!equal(answer, expected)) throw Error('Unsafe repair');
        content = expected;
      }
      return { content: JSON.stringify(content) };
    }
  };
  const agents = Object.entries(instructions).map(([id, text]) => ({
    id, name: id, instructions: text, model: provider.id, tools: []
  }));
  const workflow = defineWorkflow({ id: 'mozhi', name: 'Variable review', steps: [
    inputStep(), agentStep('triage', agents[0], { input: 'triage:{{input.facts}}' }),
    agentStep('repair', agents[1], { input: 'repair:{{nodes.triage.content}}' }),
    outputStep('final', { inputFrom: 'nodes.repair.content' })
  ] }).workflow;
  const runtime = new OmegaRuntime({ providers: new ProviderRegistry().register(provider) });
  const runner = new AgentWorkflowRunner({ agents, runtime, onEvent });
  const args = { input: { facts: JSON.stringify(facts) } };
  const result = checkpoint ? await runner.resume(workflow, args, { checkpoint }) : await runner.run(workflow, args);
  if (result.status !== 'succeeded') throw Error('Review failed');
  return JSON.parse(result.output);
}
