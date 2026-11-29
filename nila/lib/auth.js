const crypto = require('crypto');

const sha = (v) => crypto.createHash('sha256').update(String(v)).digest();

// Fail closed: if no access token is configured, nobody gets in.
function checkAuth(headers, env = process.env) {
  const expected = env.NILA_ACCESS_TOKEN;
  if (!expected || expected.length < 16) {
    return { ok: false, status: 503, error: 'NILA_ACCESS_TOKEN is not configured (use 16+ characters)' };
  }
  const raw = (headers && (headers.authorization || headers.Authorization)) || '';
  const m = /^Bearer\s+(.+)$/i.exec(raw);
  if (!m) return { ok: false, status: 401, error: 'unauthorized' };
  return crypto.timingSafeEqual(sha(m[1]), sha(expected))
    ? { ok: true }
    : { ok: false, status: 401, error: 'unauthorized' };
}

function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  }
  return JSON.stringify(v === undefined ? null : v);
}

const key = (env) => sha('nila-approval:' + (env.NILA_ACCESS_TOKEN || ''));
const mac = (env, tool, args, exp) =>
  crypto.createHmac('sha256', key(env)).update(`${tool}|${stable(args)}|${exp}`).digest('hex');

// An approval token proves the server itself proposed this exact action (tool + args).
function signApproval(tool, args, env = process.env, ttlSeconds = 600, now = Date.now()) {
  const exp = Math.floor(now / 1000) + ttlSeconds;
  return `${exp}.${mac(env, tool, args, exp)}`;
}

function verifyApproval(token, tool, args, env = process.env, now = Date.now()) {
  const m = /^(\d+)\.([0-9a-f]{64})$/.exec(String(token || ''));
  if (!m) return false;
  const exp = Number(m[1]);
  if (exp < Math.floor(now / 1000)) return false;
  return crypto.timingSafeEqual(Buffer.from(m[2], 'hex'), Buffer.from(mac(env, tool, args, exp), 'hex'));
}

module.exports = { checkAuth, signApproval, verifyApproval, stable };
