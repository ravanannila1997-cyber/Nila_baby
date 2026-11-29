// Single private API endpoint for NILA. Every request needs the access token.
const { neon } = require('@neondatabase/serverless');
const { checkAuth, signApproval, verifyApproval } = require('../../nila/lib/auth');
const { getProvider } = require('../../nila/lib/providers');
const { createMemory } = require('../../nila/lib/memory');
const { createTasks } = require('../../nila/lib/tasks');
const { createTools } = require('../../nila/lib/tools');
const { runAgent } = require('../../nila/lib/agent');
const { runEval } = require('../../nila/lib/evaluate');
const { redact } = require('../../nila/lib/redact');
const { ValidationError } = require('../../nila/lib/errors');

const json = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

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

      case 'chat': {
        const r = await runAgent({ instruction: b.message, provider, tools, history: Array.isArray(b.history) ? b.history.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string') : [] });
        if (r.status === 'needs_approval') r.approval_token = signApproval(r.pending.tool, r.pending.args);
        return json(200, r);
      }

      case 'approve': {
        const tool = tools.get(String(b.tool));
        if (!tool || !verifyApproval(b.token, tool.name, b.args || {})) return json(403, { error: 'invalid or expired approval' });
        const result = await tool.run(b.args || {});
        return json(200, { ok: true, result });
      }

      case 'memory.save': return json(200, await createMemory(needSql()).save({ ...b.memory, source: 'user' }));
      case 'memory.search': return json(200, { results: await createMemory(needSql()).search(b.query, { category: b.category || null }) });
      case 'memory.list': return json(200, { results: await createMemory(needSql()).list() });
      case 'memory.delete': return json(200, await createMemory(needSql()).remove(b.id));

      case 'tasks.enqueue': return json(200, await createTasks(needSql()).enqueue(b.task || {}));
      case 'tasks.list': return json(200, { tasks: await createTasks(needSql()).list() });
      case 'tasks.cancel': return json(200, await createTasks(needSql()).cancel(b.id));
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
