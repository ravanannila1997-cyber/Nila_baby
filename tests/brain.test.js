const test = require('node:test');
const assert = require('node:assert/strict');
const { authorizeTool } = require('../nila/lib/permissions');
const { validatePlan, parseJson } = require('../nila/lib/planner');

const tools = {
  get: (name) => name === 'read' ? { name, risk: 'safe' } : name === 'write' ? { name, risk: 'sensitive' } : null,
};

test('permission policy fails closed and requires approval for sensitive tools', () => {
  assert.equal(authorizeTool({ name: 'read', risk: 'safe' }, { ownerAuthenticated: true }).decision, 'allow');
  assert.equal(authorizeTool({ name: 'write', risk: 'sensitive' }, { ownerAuthenticated: true }).decision, 'needs_approval');
  assert.equal(authorizeTool({ name: 'write', risk: 'sensitive' }, { ownerAuthenticated: true, approved: true }).decision, 'allow');
  assert.equal(authorizeTool({ name: 'x', risk: 'unknown' }, { ownerAuthenticated: true }).decision, 'deny');
  assert.equal(authorizeTool({ name: 'read', risk: 'safe' }).decision, 'deny');
});

test('planner parses JSON and validates tool names and dependencies', () => {
  assert.deepEqual(parseJson('{"goal":"ok","steps":[]}').goal, 'ok');
  const p = validatePlan({ goal: 'goal', steps: [{ id: 'a', task: 'read', tool: 'read', args: {} }, { id: 'b', task: 'review', dependsOn: ['a'] }] }, tools);
  assert.equal(p.steps.length, 2);
  assert.throws(() => validatePlan({ goal: 'goal', steps: [{ id: 'a', task: 'bad', tool: 'shell_exec' }] }, tools), /unknown tool/);
  assert.throws(() => validatePlan({ goal: 'goal', steps: [{ id: 'a', task: 'bad', dependsOn: ['missing'] }] }, tools), /dependency/);
  assert.throws(() => validatePlan({ goal: 'goal', steps: [] }, tools), /1 to 12/);
});

test('planner rejects dependency cycles and malformed arguments', () => {
  assert.throws(() => validatePlan({
    goal: 'cycle',
    steps: [
      { id: 'a', task: 'first', dependsOn: ['b'] },
      { id: 'b', task: 'second', dependsOn: ['a'] },
    ],
  }, tools), /dependency cycle/);
  assert.throws(() => validatePlan({
    goal: 'bad args',
    steps: [{ id: 'a', task: 'read', args: ['not', 'an', 'object'] }],
  }, tools), /args must be an object/);
});
