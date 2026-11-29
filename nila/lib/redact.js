// Removes anything that looks like a secret from text before it is logged or shown.
const PG_URL = /(postgres(?:ql)?:\/\/)[^\s:@]+:[^\s@]+@/gi;
const BEARER = /(Bearer\s+)[A-Za-z0-9._\-]{16,}/gi;
const TOKENS = [
  /sk-[A-Za-z0-9_\-]{16,}/g,
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /hf_[A-Za-z0-9]{20,}/g,
];

function redact(text, env = process.env) {
  let s = String(text == null ? '' : text);
  s = s.replace(PG_URL, '$1***:***@').replace(BEARER, '$1***');
  for (const re of TOKENS) s = s.replace(re, '[REDACTED]');
  // Also hide the exact values of configured secrets.
  for (const k of ['NILA_ACCESS_TOKEN', 'ANTHROPIC_API_KEY', 'NILA_OPENAI_API_KEY', 'GITHUB_TOKEN', 'DATABASE_URL']) {
    const v = env && env[k];
    if (v && v.length >= 8) s = s.split(v).join('[REDACTED]');
  }
  return s;
}
module.exports = { redact };
