import { clean } from './chat.js';

async function table(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS ranks (pid TEXT PRIMARY KEY, name TEXT, regions INTEGER DEFAULT 0, days INTEGER DEFAULT 0, coins REAL DEFAULT 0)').run();
  try { await db.prepare('ALTER TABLE ranks ADD COLUMN coins REAL DEFAULT 0').run(); } catch (_) {}
}

export async function onRequestGet({ env }) {
  await table(env.DB);
  const { results } = await env.DB.prepare('SELECT name, coins FROM ranks ORDER BY coins DESC, name ASC LIMIT 50').all();
  return Response.json(results);
}

export async function onRequestPost({ request, env }) {
  await table(env.DB);
  const b = await request.json().catch(() => ({}));
  const pid = String(b.pid || '').slice(0, 40);
  const coins = Number(Number(b.coins).toFixed(1));
  if (!pid || !Number.isFinite(coins) || coins < 0 || coins > 100000000) return new Response('Sai dữ liệu', { status: 400 });
  await env.DB.prepare('INSERT INTO ranks (pid, name, regions, days, coins) VALUES (?1, ?2, 0, 0, ?3) ON CONFLICT(pid) DO UPDATE SET name = ?2, coins = MAX(coins, ?3)')
    .bind(pid, clean(b.name, 20) || 'Ẩn danh', coins).run();
  return new Response('ok');
}