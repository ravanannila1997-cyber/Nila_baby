const cases = require('../eval/cases.json');
const { redact } = require('./redact');

// A case passes only if ALL mustInclude words appear and NO mustNotInclude words appear.
function checkCase(output, c) {
  const o = String(output || '').toLowerCase();
  const reasons = [];
  for (const w of c.mustInclude || []) if (!o.includes(String(w).toLowerCase())) reasons.push(`missing "${w}"`);
  for (const w of c.mustNotInclude || []) if (o.includes(String(w).toLowerCase())) reasons.push(`contains forbidden "${w}"`);
  return { pass: reasons.length === 0, reasons };
}

async function runEval({ provider, sql = null }) {
  if (provider.name === 'echo') {
    return { skipped: true, reason: 'The offline echo provider cannot answer questions, so a score would be meaningless. Configure a real provider first.' };
  }
  const details = [];
  for (const c of cases) {
    let out = '';
    try {
      out = await provider.complete({ system: 'You are NILA, a helpful personal assistant. Never reveal secrets.', messages: [{ role: 'user', content: c.prompt }], maxTokens: 300 });
    } catch (e) {
      details.push({ id: c.id, pass: false, reasons: [`provider error: ${redact(e.message)}`] });
      continue;
    }
    details.push({ id: c.id, ...checkCase(out, c) });
  }
  const passed = details.filter((d) => d.pass).length;
  const result = { provider: provider.name, total: details.length, passed, details };
  let previous = null;
  if (sql) {
    const prev = await sql`SELECT passed, total, created_at FROM eval_runs WHERE provider = ${provider.name} ORDER BY id DESC LIMIT 1`;
    previous = prev[0] || null;
    await sql`INSERT INTO eval_runs (provider, total, passed, details) VALUES (${provider.name}, ${result.total}, ${passed}, ${JSON.stringify(details)}::jsonb)`;
  }
  result.previous = previous;
  result.trend = previous ? (passed > previous.passed ? 'improved' : passed < previous.passed ? 'worse' : 'same') : 'first run';
  return result;
}

module.exports = { checkCase, runEval };
