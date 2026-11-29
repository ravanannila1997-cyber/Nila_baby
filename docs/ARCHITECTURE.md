# NILA AI - Architecture (Stage 1)

```
Phone browser (public/index.html)
        | HTTPS + Bearer token
        v
Netlify Function  netlify/functions/nila.js   <- single private endpoint
        |
        +-- auth.js        token check (fails closed) + signed approvals
        +-- providers.js   AI adapters: anthropic | openai_compatible | echo(offline)
        +-- agent.js       plan -> act -> inspect -> report loop (max 5 steps)
        +-- tools.js       tool registry; risk "sensitive" => human approval
        +-- memory.js      save/search/update/delete, duplicate detection
        +-- tasks.js       queue: priority, retry+backoff, checkpoint, cancel
        +-- evaluate.js    test cases + history in eval_runs
        +-- redact.js      strips secrets from logs and replies
        v
Neon PostgreSQL (db/schema.sql)
```

Swap an AI provider by editing only `providers.js`. Add a tool by adding one `add({...})` in `tools.js`.

## Security rules enforced in code
- No `NILA_ACCESS_TOKEN` configured => every request is rejected (503).
- Secrets only from environment variables; output passes through `redact()`.
- Sensitive tools (`memory_delete`) never run from the agent loop. The server returns a signed, 10-minute approval token bound to the exact tool and arguments; only `approve` with that token runs it.
- Tool results are wrapped as untrusted data to reduce prompt-injection from files/webpages.
- GitHub reads only for repos listed in `NILA_GITHUB_ALLOWED_REPOS`; paths with `..` rejected.
