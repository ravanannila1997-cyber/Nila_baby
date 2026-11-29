const test = require('node:test');
const assert = require('node:assert');
const { getProvider } = require('../nila/lib/providers');

test('Gemini provider sends API key in header and parses response', async () => {
  let request;
  const fake = async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'hello from Gemini' }] } }] }),
    };
  };
  const provider = getProvider({ NILA_PROVIDER: 'gemini', GEMINI_API_KEY: 'private-test-key', NILA_MODEL: 'test-model' }, fake);
  const output = await provider.complete({
    system: 'system prompt',
    messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }],
  });
  assert.equal(output, 'hello from Gemini');
  assert.equal(request.options.headers['x-goog-api-key'], 'private-test-key');
  assert.ok(!request.url.includes('private-test-key'));
  const payload = JSON.parse(request.options.body);
  assert.equal(payload.contents[0].role, 'user');
  assert.equal(payload.contents[1].role, 'model');
  assert.equal(payload.systemInstruction.parts[0].text, 'system prompt');
});

test('Gemini provider reports missing key/model clearly', () => {
  assert.throws(() => getProvider({ NILA_PROVIDER: 'gemini', GEMINI_API_KEY: 'key' }), /not fully configured/);
});

test('Gemini provider rejects empty candidate text', async () => {
  const fake = async () => ({ ok: true, json: async () => ({ candidates: [] }) });
  const provider = getProvider({ NILA_PROVIDER: 'gemini', GEMINI_API_KEY: 'key', NILA_MODEL: 'model' }, fake);
  await assert.rejects(provider.complete({ system: '', messages: [] }), /returned no text/);
});
