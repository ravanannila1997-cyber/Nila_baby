const { ValidationError } = require('./errors');

// Wait longer after each failed attempt: 60s, 120s, 240s ... capped at 1 hour.
const backoffSeconds = (attempts) => Math.min(30 * 2 ** Math.max(attempts, 1), 3600);

function createTasks(sql) {
  return {
    async enqueue({ type, payload = {}, priority = 5, maxAttempts = 3 }) {
      type = String(type || '').trim();
      if (!/^[a-z_]{1,40}$/.test(type)) throw new ValidationError('type must be lowercase letters/underscore');
      priority = Math.min(Math.max(parseInt(priority, 10) || 5, 1), 9);
      maxAttempts = Math.min(Math.max(parseInt(maxAttempts, 10) || 3, 1), 10);
      const rows = await sql`INSERT INTO tasks (type, payload, priority, max_attempts)
        VALUES (${type}, ${JSON.stringify(payload)}::jsonb, ${priority}, ${maxAttempts}) RETURNING id`;
      return { id: rows[0].id };
    },

    // Atomically takes the highest-priority due task (lower number = more urgent).
    async claimNext() {
      const rows = await sql`
        UPDATE tasks SET status = 'running', attempts = attempts + 1, started_at = now()
        WHERE id = (SELECT id FROM tasks WHERE status = 'queued' AND run_after <= now()
                    ORDER BY priority ASC, id ASC FOR UPDATE SKIP LOCKED LIMIT 1)
        RETURNING *`;
      return rows[0] || null;
    },

    async checkpoint(id, data) {
      await sql`UPDATE tasks SET checkpoint = ${JSON.stringify(data)}::jsonb WHERE id = ${Number(id)}`;
    },

    async complete(id, result, status = 'done') {
      if (!['done', 'waiting_approval'].includes(status)) throw new ValidationError('bad status');
      await sql`UPDATE tasks SET status = ${status}, result = ${JSON.stringify(result)}::jsonb, finished_at = now() WHERE id = ${Number(id)}`;
    },

    // Retry later if attempts remain, otherwise mark failed.
    async fail(task, errorMessage) {
      const msg = String(errorMessage).slice(0, 500);
      if (task.attempts < task.max_attempts) {
        const delay = backoffSeconds(task.attempts);
        await sql`UPDATE tasks SET status = 'queued', error = ${msg}, run_after = now() + (${delay} * interval '1 second') WHERE id = ${task.id}`;
        return { retry: true, delay };
      }
      await sql`UPDATE tasks SET status = 'failed', error = ${msg}, finished_at = now() WHERE id = ${task.id}`;
      return { retry: false };
    },

    async cancel(id) {
      const rows = await sql`UPDATE tasks SET status = 'cancelled', finished_at = now()
        WHERE id = ${Number(id)} AND status IN ('queued','running','waiting_approval') RETURNING id`;
      return { cancelled: rows.length > 0 };
    },

    async list({ limit = 20 } = {}) {
      limit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
      return sql`SELECT id, type, status, priority, attempts, max_attempts, error, created_at, finished_at FROM tasks ORDER BY id DESC LIMIT ${limit}`;
    },
  };
}

module.exports = { createTasks, backoffSeconds };
