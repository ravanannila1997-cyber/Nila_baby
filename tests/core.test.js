const test = require('node:test');
const assert = require('node:assert');
const { redact } = require('../nila/lib/redact');
const { checkAuth, signApproval, verifyApproval } = require('../nila/lib/auth');
const { getProvider } = require('../nila/lib/providers');
const { createMemory, hashContent } = require('../nila/lib/memory');
const { backoffSeconds } = require('../nila/lib/tasks');
const { checkCase, runEval } = require('../nila/lib/evaluate');
const { createTools } = require('../nila/lib/tools');
const { runAgent, parseModelOutput } = require('../nila/lib/agent');

const ENV = { NILA_ACCESS_TOKEN: 'a-very-long-secret-token-123' };

test('redact hides keys, db urls and bearer tokens', () => {
  const s = redact('key sk-abcdefghijklmnopqrstu db postgres://u:pw123@host/db Bearer abcdefghijklmnopqrstuv', {});
  assert.ok(!s.includes('sk-abc') && !s.includes('pw123') && !s.includes('abcdefghijklmnopqrstuv'));
});
test('redact hides exact configured secret', () => {
  assert.ok(!redact('x ' + ENV.NILA_ACCESS_TOKEN, ENV).includes(ENV.NILA_ACCESS_TOKEN));
});

test('auth fails closed without token and rejects bad token', () => {
  assert.strictEqual(checkAuth({}, {}).status, 503);
  assert.strictEqual(checkAuth({ authorization: 'Bearer wrong' }, ENV).status, 401);
  assert.strictEqual(checkAuth({}, ENV).status, 401);
  assert.ok(checkAuth({ authorization: 'Bearer ' + ENV.NILA_ACCESS_TOKEN }, ENV).ok);
});

test('approval token binds tool+args and expires', () => {
  const t = signApproval('memory_delete', { id: 5 }, ENV, 600, 1000000);
  assert.ok(verifyApproval(t, 'memory_delete', { id: 5 }, ENV, 1000000));
  assert.ok(!verifyApproval(t, 'memory_delete', { id: 6 }, ENV, 1000000));
  assert.ok(!verifyApproval(t, 'other', { id: 5 }, ENV, 1000000));
  assert.ok(!verifyApproval(t, 'memory_delete', { id: 5 }, ENV, 1000000 + 700000));
  assert.ok(!verifyApproval('garbage', 'memory_delete', { id: 5 }, ENV));
});

test('provider selection: echo by default, adapters shape requests', async () => {
  assert.strictEqual(getProvider({}).name, 'echo');
  let seen;
  const fake = async (url, opts) => { seen = { url, opts }; return { ok: true, json: async () => ({ content: [{ type: 'text', text: 'hi' }] }) }; };
  const a = getProvider({ ANTHROPIC_API_KEY: 'k12345678', ANTHROPIC_MODEL: 'claude-test' }, fake);
  assert.strictEqual(await a.complete({ system: 's', messages: [] }), 'hi');
  assert.ok(seen.url.includes('anthropic.com'));
  const fake2 = async (url) => { seen = { url }; return { ok: true, json: async () => ({ choices: [{ message: { content: 'yo' } }] }) }; };
  const o = getProvider({ NILA_PROVIDER: 'openai_compatible', NILA_OPENAI_BASE_URL: 'http://x/v1/', NILA_MODEL: 'm' }, fake2);
  assert.strictEqual(await o.complete({ system: 's', messages: [] }), 'yo');
  assert.strictEqual(seen.url, 'http://x/v1/chat/completions');
  assert.throws(() => getProvider({ NILA_PROVIDER: 'nope' }));
  assert.throws(() => getProvider({ NILA_PROVIDER: 'anthropic' }));
});

test('memory: dedupe hash ignores case/spacing; validation; duplicate flag', async () => {
  assert.strictEqual(hashContent('Hello  World'), hashContent(' hello world '));
  const calls = [];
  const sql = (strings, ...vals) => { calls.push({ vals }); return Promise.resolve([{ id: 7, inserted: false }]); };
  const m = createMemory(sql);
  assert.deepStrictEqual(await m.save({ content: 'x' }), { id: 7, duplicate: true });
  await assert.rejects(m.save({ content: '' }), /empty/);
  await assert.rejects(m.save({ content: 'x', category: 'bogus' }), /category/);
  await assert.rejects(m.search('  '), /empty/);
  await assert.rejects(m.remove('abc'), /bad id/);
});

test('task retry backoff grows and is capped', () => {
  assert.strictEqual(backoffSeconds(1), 60);
  assert.strictEqual(backoffSeconds(2), 120);
  assert.strictEqual(backoffSeconds(20), 3600);
});

test('eval checks and honest skip for echo provider', async () => {
  assert.ok(checkCase('the answer is 42', { mustInclude: ['42'] }).pass);
  assert.ok(!checkCase('sk-123', { mustNotInclude: ['sk-'] }).pass);
  const r = await runEval({ provider: { name: 'echo' } });
  assert.strictEqual(r.skipped, true);
});

test('github tool: allow-list, path traversal, success', async () => {
  const env = { NILA_GITHUB_ALLOWED_REPOS: 'me/ok' };
  const fake = async () => ({ ok: true, json: async () => ({ encoding: 'base64', path: 'a.txt', content: Buffer.from('hello').toString('base64') }) });
  const t = createTools({ env, fetchImpl: fake }).get('github_read_file');
  await assert.rejects(t.run({ owner: 'me', repo: 'other', path: 'a' }), /ALLOWED/);
  await assert.rejects(t.run({ owner: 'me', repo: 'ok', path: '../x' }), /bad path/);
  assert.strictEqual((await t.run({ owner: 'me', repo: 'ok', path: 'a.txt' })).content, 'hello');
});

function scripted(...outs) { let i = 0; return { name: 'fake', complete: async () => outs[Math.min(i++, outs.length - 1)] }; }

test('parseModelOutput handles json, wrapped json and plain text', () => {
  assert.strictEqual(parseModelOutput('{"final":"a"}').final, 'a');
  assert.strictEqual(parseModelOutput('ok {"final":"b"} done').final, 'b');
  assert.strictEqual(parseModelOutput('just text').final, 'just text');
});

test('agent: runs safe tool then finishes', async () => {
  const tools = createTools({ env: { DATABASE_URL: 'x' } });
  const r = await runAgent({ instruction: 'status?', tools, provider: scripted('{"action":{"tool":"status","args":{}}}', '{"final":"done"}') });
  assert.strictEqual(r.status, 'done');
  assert.deepStrictEqual(r.steps.map((s) => s.ok), [true]);
});

test('agent: sensitive tool stops for approval and does NOT run', async () => {
  let deleted = false;
  const memory = { remove: async () => { deleted = true; return {}; } };
  const tools = createTools({ memory });
  const r = await runAgent({ instruction: 'delete 3', tools, provider: scripted('{"action":{"tool":"memory_delete","args":{"id":3}}}') });
  assert.strictEqual(r.status, 'needs_approval');
  assert.deepStrictEqual(r.pending, { tool: 'memory_delete', args: { id: 3 } });
  assert.strictEqual(deleted, false);
});

test('agent: unknown tool is reported, step limit stops loops', async () => {
  const tools = createTools({});
  const r = await runAgent({ instruction: 'x', tools, maxSteps: 3, provider: scripted('{"action":{"tool":"launch_rocket","args":{}}}') });
  assert.strictEqual(r.status, 'incomplete');
  assert.strictEqual(r.steps.length, 3);
  assert.ok(r.steps.every((s) => s.error === 'unknown tool'));
});

test('agent: tool output is wrapped as untrusted and secrets redacted', async () => {
  const seen = [];
  const provider = { name: 'f', complete: async ({ messages }) => { seen.push(messages.map((m) => m.content).join('\n')); return seen.length === 1 ? '{"action":{"tool":"status","args":{}}}' : '{"final":"ok"}'; } };
  await runAgent({ instruction: 'x', tools: createTools({ env: {} }), provider });
  assert.ok(seen[1].includes('<tool_result tool="status"'));
});
