// Provider adapters. Provider-specific code lives ONLY here.
const { redact } = require('./redact');

async function post(fetchImpl, url, headers, body, env) {
  const r = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    let detail = '';
    try { detail = redact(await r.text(), env).slice(0, 200); } catch (e) { /* ignore */ }
    throw new Error(`provider HTTP ${r.status} ${detail}`.trim());
  }
  return r.json();
}

function makeGemini(env, fetchImpl) {
  return {
    name: 'gemini',
    configured: () => Boolean(env.GEMINI_API_KEY && env.NILA_MODEL),
    async complete({ system, messages, maxTokens = 800 }) {
      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '') }],
      }));
      const d = await post(
        fetchImpl,
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.NILA_MODEL)}:generateContent`,
        { 'x-goog-api-key': env.GEMINI_API_KEY },
        {
          systemInstruction: { parts: [{ text: system }] },
          contents,
          generationConfig: { maxOutputTokens: maxTokens },
        },
        env,
      );
      const text = (d.candidates || []).flatMap((c) => c.content?.parts || [])
        .map((p) => p.text || '').join('');
      if (!text) throw new Error('Gemini returned no text (check model, quota and safety response)');
      return text;
    },
  };
}

function makeAnthropic(env, fetchImpl) {
  return {
    name: 'anthropic',
    configured: () => Boolean(env.ANTHROPIC_API_KEY && env.NILA_MODEL),
    async complete({ system, messages, maxTokens = 800 }) {
      const d = await post(fetchImpl, 'https://api.anthropic.com/v1/messages',
        { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        { model: env.NILA_MODEL, max_tokens: maxTokens, system, messages }, env);
      const t = (d.content || []).find((c) => c.type === 'text');
      if (!t || !t.text) throw new Error('provider returned no text');
      return t.text;
    },
  };
}

// Works with any OpenAI-compatible endpoint (Groq, OpenRouter, Ollama, etc.).
function makeOpenAICompatible(env, fetchImpl) {
  return {
    name: 'openai_compatible',
    configured: () => Boolean(env.NILA_OPENAI_BASE_URL && env.NILA_MODEL),
    async complete({ system, messages, maxTokens = 800 }) {
      const base = String(env.NILA_OPENAI_BASE_URL).replace(/\\/+$/, '');
      const headers = env.NILA_OPENAI_API_KEY ? { authorization: `Bearer ${env.NILA_OPENAI_API_KEY}` } : {};
      const d = await post(fetchImpl, `${base}/chat/completions`, headers,
        { model: env.NILA_MODEL, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, ...messages] }, env);
      const t = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
      if (!t) throw new Error('provider returned no text');
      return t;
    },
  };
}

// Offline stand-in: works without a key but does not reason.
const echo = {
  name: 'echo',
  configured: () => true,
  async complete() {
    return JSON.stringify({ final: '[offline mode] No AI provider is configured. Configure a provider key and model to enable reasoning.' });
  },
};

function getProvider(env = process.env, fetchImpl = globalThis.fetch) {
  const adapters = {
    gemini: makeGemini(env, fetchImpl),
    anthropic: makeAnthropic(env, fetchImpl),
    openai_compatible: makeOpenAICompatible(env, fetchImpl),
    echo,
  };
  let name = env.NILA_PROVIDER;
  if (!name) {
    name = adapters.gemini.configured() ? 'gemini'
      : adapters.anthropic.configured() ? 'anthropic'
        : adapters.openai_compatible.configured() ? 'openai_compatible' : 'echo';
  }
  const p = adapters[name];
  if (!p) throw new Error(`unknown provider "${name}"`);
  if (!p.configured()) throw new Error(`provider "${name}" is not fully configured (check API key and NILA_MODEL)`);
  return p;
}

module.exports = { getProvider };
