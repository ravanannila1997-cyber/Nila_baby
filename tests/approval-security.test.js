const test = require('node:test');
const assert = require('node:assert');
const { signApproval, verifyApproval } = require('../nila/lib/auth');

const env = { NILA_ACCESS_TOKEN: 'a-long-test-secret-token' };

test('memory deletion approval is signed, argument-bound and expires', () => {
  const args = { id: 12 };
  const token = signApproval('memory_delete', args, env, 600, 1000000);
  assert.ok(verifyApproval(token, 'memory_delete', args, env, 1000000));
  assert.ok(!verifyApproval(token, 'memory_delete', { id: 13 }, env, 1000000));
  assert.ok(!verifyApproval(token, 'memory_delete', args, env, 1700000));
});
