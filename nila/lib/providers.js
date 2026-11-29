// Multi-provider adapters. API keys stay server-side and are never sent in URLs.
const { redact } = require('./redact');

async function post(fetchImpl, url, headers, body, env) {
  const r = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    let detail = '';
    try { detail = redact(await r.text(), env).slice(0, 200); } catch (_) {}
    throw new Error(`provider HTTP ${r.status} ${detail}`.trim());
  }
  return r.json();
}

function textFromOpenAI(d) {
  const value = d.choices?.[0]?.message?.content;
  if (typeof value === 'string' && value.trim()) return value;
  if (Array.isArray(value)) {
    const t = value.map((part) => part.text || '').join('');
    if (t.trim()) return t;
  }
  throw new Error('provider returned no text');
}

function makeGemini(env, fetchImpl) {
  const model = env.GEMINI_MODEL || env.NILA_MODEL;
  return {
    name: 'gemini',
    configured: () => Boolean(env.GEMINI_API_KEY && model),
    async complete({ system, messages, maxTokens = 800 }) {
      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '') }],
      }));
      const d = await post(fetchImpl,
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        { 'x-goog-api-key': env.GEMINI_API_KEY },
        { systemInstruction: { parts: [{ text: system }] }, contents,
          generationConfig: { maxOutputTokens: maxTokens } }, env);
      const result = (d.candidates || []).flatMap((c) => c.content?.parts || [])
        .map((p) => p.text || '').join('');
      if (!result.trim()) throw new Error('Gemini returned no text (check model, quota and safety response)');
      return result;
    },
  };
}

function makeAnthropic(env, fetchImpl) {
  const model = env.ANTHROPIC_MODEL || env.NILA_MODEL;
  return {
    name: 'anthropic',
    configured: () => Boolean(env.ANTHROPIC_API_KEY && model),
    async complete({ system, messages, maxTokens = 800 }) {
      const d = await post(fetchImpl, 'https://api.anthropic.com/v1/messages',
        { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        { model, max_tokens: maxTokens, system, messages }, env);
      const t = (d.content || []).find((c) => c.type === 'text');
      if (!t?.text) throw new Error('Anthropic returned no text');
      return t.text;
    },
  };
}

const OPENAI_SERVICES = [
  { name: 'groq', base: 'https://api.groq.com/openai/v1', key: 'GROQ_API_KEY', model: 'GROQ_MODEL' },
  { name: 'cerebras', base: 'https://api.cerebras.ai/v1', key: 'CEREBRAS_API_KEY', model: 'CEREBRAS_MODEL' },
  { name: 'openrouter', base: 'https://openrouter.ai/api/v1', key: 'OPENROUTER_API_KEY', model: 'OPENROUTER_MODEL' },
  { name: 'huggingface', base: 'https://router.huggingface.co/v1', key: 'HF_TOKEN', model: 'HF_MODEL' },
  { name: 'github_models', base: 'https://models.github.ai/inference', key: 'GITHUB_MODELS_TOKEN', model: 'GITHUB_MODELS_MODEL' },
  { name: 'ollama', base: 'http://localhost:11434/v1', baseEnv: 'NILA_OLLAMA_BASE_URL', key: 'OLLAMA_API_KEY', model: 'OLLAMA_MODEL', optionalKey: true },
  { name: 'custom_openai', baseEnv: 'NILA_OPENAI_BASE_URL', key: 'NILA_OPENAI_API_KEY', model: 'NILA_OPENAI_MODEL', optionalKey: true },
];

function makeCompatible(env, fetchImpl, spec) {
  const model = env[spec.model] || env.NILA_MODEL;
  const base = String(spec.baseEnv ? env[spec.baseEnv] || spec.base || '' : env[spec.base] || spec.base).replace(/\/+$/, '');
  const key = env[spec.key];
  return {
    name: spec.name,
    configured: () => Boolean(base && model && (key || spec.optionalKey)),
    async complete({ system, messages, maxTokens = 800 }) {
      const headers = key ? { authorization: `Bearer ${key}` } : {};
      if (spec.name === 'openrouter') {
        if (env.NILA_PUBLIC_URL) headers['HTTP-Referer'] = env.NILA_PUBLIC_URL;
        headers['X-Title'] = 'Nila Personal AI';
      }
      const d = await post(fetchImpl, `${base}/chat/completions`, headers,
        { model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, ...messages] }, env);
      return textFromOpenAI(d);
    },
  };
}

const echo = {
  name: 'echo',
  configured: () => true,
  async complete() {
    return JSON.stringify({ final: '[offline mode] No AI provider is configured. Add a provider key and model in server environment variables.' });
  },
};

function getProvider(env = process.env, fetchImpl = globalThis.fetch) {
  const adapters = [
    makeGemini(env, fetchImpl),
    makeCompatible(env, fetchImpl, OPENAI_SERVICES[0]),
    makeCompatible(env, fetchImpl, OPENAI_SERVICES[1]),
    makeCompatible(env, fetchImpl, OPENAI_SERVICES[2]),
    makeCompatible(env, fetchImpl, OPENAI_SERVICES[3]),
    makeCompatible(env, fetchImpl, OPENAI_SERVICES[4]),
    makeAnthropic(env, fetchImpl),
    makeCompatible(env, fetchImpl, OPENAI_SERVICES[5]),
    makeCompatible(env, fetchImpl, OPENAI_SERVICES[6]),
  ];
  const byName = Object.fromEntries(adapters.map((p) => [p.name, p]));
  let requested = String(env.NILA_PROVIDER || 'auto').trim().toLowerCase();
  if (requested === 'openai_compatible') requested = 'custom_openai';
  if (requested !== 'auto' && requested !== 'echo' && !byName[requested]) {
    throw new Error(`unknown provider "${requested}"`);
  }
  if (requested === 'echo') return echo;

  const configured = adapters.filter((p) => p.configured());
  if (requested !== 'auto' && !byName[requested].configured()) {
    throw new Error(`provider "${requested}" is not fully configured (check API key and model)`);
  }
  if (!configured.length) return echo;
  const primary = requested === 'auto' ? configured[0] : byName[requested];

  // The selected provider is tried first; all other configured providers are fallback.
  // NILA_FALLBACK=false disables failover for debugging.
  const chain = [primary, ...configured.filter((p) => p.name !== primary.name)];
  return {
    name: primary.name,
    configured: () => true,
    async complete(args) {
      const errors = [];
      for (let i = 0; i < chain.length; i++) {
        try { return await chain[i].complete(args); }
        catch (error) {
          errors.push(`${chain[i].name}: ${redact(error.message || String(error), env).slice(0, 180)}`);
          if (String(env.NILA_FALLBACK || 'true').toLowerCase() === 'false') break;
        }
      }
      throw new Error(`all configured AI providers failed: ${errors.join(' | ')}`);
    },
  };
}

module.exports = { getProvider, OPENAI_SERVICES };
