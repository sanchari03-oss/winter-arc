import { neon } from '@neondatabase/serverless';

const STATE_ID = 'default';

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS winter_arc_state (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
}

export default async function handler(req, res) {
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ error: 'DATABASE_URL is not configured' });
  }

  const sql = neon(process.env.DATABASE_URL);

  try {
    await ensureTable(sql);

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT data, updated_at
        FROM winter_arc_state
        WHERE id = ${STATE_ID}
        LIMIT 1
      `;
      if (!rows.length) {
        return res.status(200).json({ data: null, updatedAt: null });
      }
      return res.status(200).json({ data: rows[0].data, updatedAt: rows[0].updated_at });
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const data = body?.data ?? body;
      if (!data || typeof data !== 'object') {
        return res.status(400).json({ error: 'Invalid state payload' });
      }

      const rows = await sql`
        INSERT INTO winter_arc_state (id, data, updated_at)
        VALUES (${STATE_ID}, ${JSON.stringify(data)}::jsonb, now())
        ON CONFLICT (id)
        DO UPDATE SET data = EXCLUDED.data, updated_at = now()
        RETURNING updated_at
      `;
      return res.status(200).json({ ok: true, updatedAt: rows[0]?.updated_at || null });
    }

    res.setHeader('Allow', 'GET, PUT, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('winter-arc /api/state error:', err);
    return res.status(500).json({ error: 'Database error' });
  }
}
