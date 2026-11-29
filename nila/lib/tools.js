// Tool registry. risk "sensitive" tools can never run without human approval.
const { ValidationError } = require('./errors');

function createTools({ memory = null, env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const needDb = () => { if (!memory) throw new Error('database is not configured (DATABASE_URL)'); return memory; };
  const tools = {};
  const add = (t) => { tools[t.name] = t; };

  add({
    name: 'status', risk: 'safe',
    description: 'Show which services are CONFIGURED (not tested). args: {}',
    async run() {
      const has = (k) => Boolean(env[k]);
      return {
        note: 'configured = environment variable present. It does NOT prove the service works.',
        database: has('DATABASE_URL'),
        gemini: has('GEMINI_API_KEY') && has('NILA_MODEL'),
        anthropic: has('ANTHROPIC_API_KEY') && has('NILA_MODEL'),
        openai_compatible: Boolean(env.NILA_OPENAI_BASE_URL && env.NILA_MODEL),
        github: has('GITHUB_TOKEN'),
        kaggle: Boolean(env.KAGGLE_USERNAME && env.KAGGLE_KEY),
      };
    },
  });

  add({
    name: 'memory_save', risk: 'safe',
    description: 'Save a memory. args: {content, category?, tags?}',
    run: (a) => needDb().save({ ...a, source: 'agent' }),
  });
  add({
    name: 'memory_search', risk: 'safe',
    description: 'Keyword search memories. args: {query, category?}',
    run: (a) => needDb().search(a.query, { category: a.category || null }),
  });
  add({
    name: 'memory_delete', risk: 'sensitive',
    description: 'Delete a memory by id (needs signed human approval). args: {id}',
    run: (a) => needDb().remove(a.id),
  });

  add({
    name: 'github_read_file', risk: 'safe',
    description: 'Read a file from an allow-listed GitHub repo. args: {owner, repo, path, ref?}',
    async run({ owner, repo, path, ref }) {
      const allowed = String(env.NILA_GITHUB_ALLOWED_REPOS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (!allowed.includes(`${owner}/${repo}`.toLowerCase())) throw new ValidationError('repo is not in NILA_GITHUB_ALLOWED_REPOS');
      if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) throw new ValidationError('bad owner/repo');
      path = String(path || '');
      if (!path || path.includes('..') || path.startsWith('/')) throw new ValidationError('bad path');
      const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}` +
        (ref ? `?ref=${encodeURIComponent(ref)}` : '');
      const headers = { accept: 'application/vnd.github+json', 'user-agent': 'nila-ai' };
      if (env.GITHUB_TOKEN) headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
      const r = await fetchImpl(url, { headers });
      if (!r.ok) throw new Error(`GitHub HTTP ${r.status}`);
      const d = await r.json();
      if (Array.isArray(d)) return { type: 'dir', entries: d.map((e) => `${e.type}:${e.name}`).slice(0, 100) };
      if (d.encoding !== 'base64') throw new Error('unsupported file encoding');
      const content = Buffer.from(d.content, 'base64').toString('utf8');
      return { type: 'file', path: d.path, truncated: content.length > 6000, content: content.slice(0, 6000) };
    },
  });

  return {
    get: (name) => tools[name] || null,
    list: () => Object.values(tools).map(({ name, description, risk }) => ({ name, description, risk })),
  };
}

module.exports = { createTools };
