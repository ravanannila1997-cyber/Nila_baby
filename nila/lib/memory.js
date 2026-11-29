const crypto = require('crypto');
const { ValidationError } = require('./errors');

const CATEGORIES = ['general', 'personal', 'project', 'preference', 'knowledge'];
const normalize = (t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim();
const hashContent = (t) => crypto.createHash('sha256').update(normalize(t)).digest('hex');
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

function createMemory(sql) {
  return {
    // Saves one memory. Exact duplicates (ignoring case/spacing) are merged, not repeated.
    async save({ content, category = 'general', tags = [], source = 'user', kind = 'user' }) {
      content = String(content || '').trim();
      if (!content) throw new ValidationError('content is empty');
      if (content.length > 4000) throw new ValidationError('content too long (max 4000 characters)');
      if (!CATEGORIES.includes(category)) throw new ValidationError(`category must be one of: ${CATEGORIES.join(', ')}`);
      if (!['user', 'knowledge'].includes(kind)) throw new ValidationError('kind must be user or knowledge');
      tags = (Array.isArray(tags) ? tags : []).map((t) => String(t).slice(0, 30)).slice(0, 10);
      source = String(source).slice(0, 200);
      const rows = await sql`
        INSERT INTO memories (content, content_hash, category, kind, tags, source)
        VALUES (${content}, ${hashContent(content)}, ${category}, ${kind}, ${tags}, ${source})
        ON CONFLICT (content_hash) DO UPDATE SET updated_at = now()
        RETURNING id, (xmax = 0) AS inserted`;
      return { id: rows[0].id, duplicate: !rows[0].inserted };
    },

    // Keyword search (full-text OR substring). Semantic search needs embeddings: not built yet.
    async search(query, { category = null, limit = 10 } = {}) {
      const q = String(query || '').trim().slice(0, 200);
      if (!q) throw new ValidationError('query is empty');
      limit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);
      const like = '%' + escapeLike(q) + '%';
      return sql`
        SELECT id, content, category, kind, verified, tags, source, created_at
        FROM memories
        WHERE (to_tsvector('simple', content) @@ plainto_tsquery('simple', ${q}) OR content ILIKE ${like})
          AND (${category}::text IS NULL OR category = ${category})
        ORDER BY created_at DESC LIMIT ${limit}`;
    },

    async list({ limit = 20 } = {}) {
      limit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
      return sql`SELECT id, content, category, kind, verified, tags, source, created_at FROM memories ORDER BY created_at DESC LIMIT ${limit}`;
    },

    async update(id, { content, category, tags }) {
      id = Number(id);
      if (!Number.isInteger(id) || id < 1) throw new ValidationError('bad id');
      if (content !== undefined) {
        content = String(content).trim();
        if (!content || content.length > 4000) throw new ValidationError('bad content');
      }
      if (category !== undefined && !CATEGORIES.includes(category)) throw new ValidationError('bad category');
      const hash = content !== undefined ? hashContent(content) : null;
      const tg = Array.isArray(tags) ? tags.map((t) => String(t).slice(0, 30)).slice(0, 10) : null;
      const rows = await sql`
        UPDATE memories SET
          content = COALESCE(${content ?? null}, content),
          content_hash = COALESCE(${hash}, content_hash),
          category = COALESCE(${category ?? null}, category),
          tags = COALESCE(${tg}, tags),
          updated_at = now()
        WHERE id = ${id} RETURNING id`;
      return { updated: rows.length > 0 };
    },

    async remove(id) {
      id = Number(id);
      if (!Number.isInteger(id) || id < 1) throw new ValidationError('bad id');
      const rows = await sql`DELETE FROM memories WHERE id = ${id} RETURNING id`;
      return { deleted: rows.length > 0 };
    },
  };
}

module.exports = { createMemory, hashContent, normalize, CATEGORIES };
