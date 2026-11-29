// Central tool authorization policy. Unknown or malformed tool risk fails closed.
const SAFE_RISK = 'safe';
const APPROVAL_RISK = 'sensitive';

function authorizeTool(tool, { ownerAuthenticated = false, approved = false } = {}) {
  if (!ownerAuthenticated) return { decision: 'deny', reason: 'owner authentication required' };
  if (!tool || typeof tool.name !== 'string') return { decision: 'deny', reason: 'unknown tool' };
  if (tool.risk === SAFE_RISK) return { decision: 'allow', reason: 'read/low-risk tool' };
  if (tool.risk === APPROVAL_RISK) {
    return approved
      ? { decision: 'allow', reason: 'explicit approval verified by caller' }
      : { decision: 'needs_approval', reason: 'sensitive action requires human approval' };
  }
  return { decision: 'deny', reason: 'tool risk is not explicitly classified' };
}

module.exports = { authorizeTool, SAFE_RISK, APPROVAL_RISK };
