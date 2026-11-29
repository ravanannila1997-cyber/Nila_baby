const test = require('node:test');
const assert = require('node:assert');
const { getProvider } = require('../nila/lib/providers');

test('OpenAI-compatible providers use individual server-side keys and model names', async () => {
  const providers = [
    ['groq', 'GROQ_API_KEY', 'GROQ_MODEL', 'https://api.groq.com/openai/v1'],
    ['cerebras', 'CEREBRAS_API_KEY', 'CEREBRAS_MODEL', 'https://api.cerebras.ai/v1'],
    ['openrouter', 'OPENROUTER_API_KEY', 'OPENROUTER_MODEL', 'https://openrouter.ai/api/v1'],
    ['huggingface', 'HF_TOKEN', 'HF_MODEL', 'https://router.huggingface.co/v1'],
    ['github_models', 'GITHUB_MODELS_TOKEN', 'GITHUB_MODELS_MODEL', 'https://models.github.ai/inference'],
  ];
  for (const [name, keyName, modelName, base] of providers) {
    let req;
    const env = { NILA_PROVIDER: name, [keyName]: 'secret-test-key', [modelName]: 'test-model' };
    const provider = getProvider(env, async (url, options) => {
      req = { url, options };
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'response' } }] }) };
    });
    assert.equal(await provider.complete({ system: 's', messages: [] }), 'response');
    assert.equal(req.url, base + '/chat/completions');
    assert.equal(req.options.headers.authorization, 'Bearer secret-test-key');
    assert.ok(!req.url.includes('secret-test-key'));
  }
});

test('provider router falls back after primary provider failure', async () => {
  let calls = 0;
  const provider = getProvider({
    NILA_PROVIDER: 'groq',
    GROQ_API_KEY: 'groq-key', GROQ_MODEL: 'g-model',
    CEREBRAS_API_KEY: 'cerebras-key', CEREBRAS_MODEL: 'c-model',
  }, async (url) => {
    calls++;
    if (url.includes('groq.com')) return { ok: false, status: 429, text: async () => 'quota exceeded' };
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'fallback response' } }] }) };
  });
  assert.equal(await provider.complete({ system: '', messages: [] }), 'fallback response');
  assert.equal(calls, 2);
});

test('explicit echo remains offline and auto chooses echo with no keys', async () => {
  assert.equal(getProvider({}).name, 'echo');
  assert.equal(getProvider({ NILA_PROVIDER: 'echo' }).name, 'echo');
});

test('Ollama works without an API key when model and endpoint are configured', async () => {
  let url;
  const provider = getProvider({ NILA_PROVIDER: 'ollama', OLLAMA_MODEL: 'local-model', NILA_OLLAMA_BASE_URL: 'http://localhost:11434/v1/' },
    async (u) => {
      url = u;
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'local' } }] }) };
    });
  assert.equal(await provider.complete({ system: '', messages: [] }), 'local');
  assert.equal(url, 'http://localhost:11434/v1/chat/completions');
});
