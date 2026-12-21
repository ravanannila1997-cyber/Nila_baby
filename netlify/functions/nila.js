// Single private API endpoint for NILA. Every request needs the access token.
const { neon } = require('@neondatabase/serverless');
const { checkAuth, signApproval, verifyApproval } = require('../../nila/lib/auth');
const { getProvider } = require('../../nila/lib/providers');
const { createMemory } = require('../../nila/lib/memory');
const { createTasks } = require('../../nila/lib/tasks');
const { createTools } = require('../../nila/lib/tools');
const { runAgent } = require('../../nila/lib/agent');
const { createPlan } = require('../../nila/lib/planner');
const { runEval } = require('../../nila/lib/evaluate');
const { redact } = require('../../nila/lib/redact');
const { ValidationError } = require('../../nila/lib/errors');

const json = (code, body) => ({
  statusCode: code,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only' });
  const auth = checkAuth(event.headers);
  if (!auth.ok) return json(auth.status, { error: auth.error });
  if ((event.body || '').length > 20000) return json(413, { error: 'request too large' });

  let b;
  try { b = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'bad json' }); }

  try {
    const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
    const needSql = () => { if (!sql) throw new ValidationError('DATABASE_URL is not configured'); return sql; };
    const memory = sql ? createMemory(sql) : null;
    const tools = createTools({ memory });
    const provider = getProvider();

    switch (b.action) {
      case 'status':
        return json(200, { provider: provider.name, tools: tools.list(), config: await tools.get('status').run() });

      // Agent Brain planning is a separate, non-executing step.
      case 'plan': {
        if (typeof b.message !== 'string' || !b.message.trim()) return json(400, { error: 'message is required' });
        const plan = await createPlan({ instruction: b.message, provider, tools });
        return json(200, { status: 'planned', plan });
      }

      case 'chat': {
        if (typeof b.message !== 'string' || !b.message.trim()) return json(400, { error: 'message is required' });
        const r = await runAgent({
          instruction: b.message,
          provider,
          tools,
          history: Array.isArray(b.history)
            ? b.history.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-10)
            : [],
        });
        if (r.status === 'needs_approval') r.approval_token = signApproval(r.pending.tool, r.pending.args);
        return json(200, r);
      }

      case 'approve': {
        const tool = tools.get(String(b.tool));
        if (!tool || tool.risk !== 'sensitive' || !verifyApproval(b.token, tool.name, b.args || {})) {
          return json(403, { error: 'invalid or expired approval' });
        }
        const result = await tool.run(b.args || {});
        return json(200, { ok: true, result });
      }

      case 'memory.save':
        return json(200, await createMemory(needSql()).save({ ...b.memory, source: 'user' }));
      case 'memory.search':
        return json(200, { results: await createMemory(needSql()).search(b.query, { category: b.category || null }) });
      case 'memory.list':
        return json(200, { results: await createMemory(needSql()).list() });

      // A two-step delete prevents a valid console token alone from silently deleting data.
      case 'memory.delete.prepare': {
        const id = Number(b.id);
        if (!Number.isInteger(id) || id < 1) return json(400, { error: 'bad id' });
        return json(200, { id, approval_token: signApproval('memory_delete', { id }), expires_in_seconds: 600 });
      }
      case 'memory.delete': {
        const id = Number(b.id);
        if (!Number.isInteger(id) || id < 1) return json(400, { error: 'bad id' });
        if (!verifyApproval(b.approval_token, 'memory_delete', { id })) return json(403, { error: 'approval required or expired; call memory.delete.prepare first' });
        return json(200, await createMemory(needSql()).remove(id));
      }

      case 'tasks.enqueue':
        return json(200, await createTasks(needSql()).enqueue(b.task || {}));

      // Store a long-running agent request instead of keeping the phone request open.
      case 'agent.enqueue': {
        if (typeof b.message !== 'string' || !b.message.trim()) return json(400, { error: 'message is required' });
        if (b.message.length > 4000) return json(413, { error: 'message too long (max 4000 characters)' });
        const queued = await createTasks(needSql()).enqueue({
          type: 'agent',
          payload: { instruction: b.message.trim() },
          priority: b.priority,
          maxAttempts: b.maxAttempts,
        });
        return json(202, { status: 'queued', ...queued });
      }

      case 'tasks.list': return json(200, { tasks: await createTasks(needSql()).list() });
      case 'tasks.cancel': return json(200, await createTasks(needSql()).cancel(b.id));

      // Bounded worker batch: callers can process at most five queued tasks per request.
      case 'tasks.run_batch': {
        const requested = Number.isInteger(Number(b.limit)) ? Number(b.limit) : 3;
        const limit = Math.min(Math.max(requested, 1), 5);
        const q = createTasks(needSql());
        const results = [];
        for (let i = 0; i < limit; i++) {
          const task = await q.claimNext();
          if (!task) break;
          try {
            if (task.type !== 'agent') throw new Error(`no handler for task type "${task.type}"`);
            if (!task.payload || typeof task.payload.instruction !== 'string' || !task.payload.instruction.trim()) {
              throw new Error('agent task is missing its instruction');
            }
            const r = await runAgent({ instruction: task.payload.instruction, provider, tools });
            await q.complete(task.id, r, r.status === 'needs_approval' ? 'waiting_approval' : 'done');
            results.push({ id: task.id, status: r.status });
          } catch (e) {
            const failure = await q.fail(task, redact(e.message));
            results.push({ id: task.id, status: 'error', retry: failure.retry });
          }
        }
        return json(200, { processed: results.length, results });
      }

      case 'tasks.run_next': {
        const q = createTasks(needSql());
        const task = await q.claimNext();
        if (!task) return json(200, { ran: false });
        try {
          if (task.type !== 'agent') throw new Error(`no handler for task type "${task.type}"`);
          const r = await runAgent({ instruction: task.payload.instruction, provider, tools });
          await q.complete(task.id, r, r.status === 'needs_approval' ? 'waiting_approval' : 'done');
          return json(200, { ran: true, id: task.id, status: r.status });
        } catch (e) {
          const f = await q.fail(task, redact(e.message));
          return json(200, { ran: true, id: task.id, status: 'error', retry: f.retry });
        }
      }

      case 'eval.run': return json(200, await runEval({ provider, sql }));

      default: return json(400, { error: 'unknown action' });
    }
  } catch (e) {
    const code = e instanceof ValidationError ? 400 : 500;
    return json(code, { error: redact(e.message) });
  }
};
